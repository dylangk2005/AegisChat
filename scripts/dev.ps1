<#
.SYNOPSIS
    AegisChat v2.1 - Windows Infrastructure & Workspace Management Script
.EXAMPLE
    .\scripts\dev.ps1 up
    .\scripts\dev.ps1 up-all
    .\scripts\dev.ps1 down-all
    .\scripts\dev.ps1 status
    .\scripts\dev.ps1 logs aegis-postgres
    .\scripts\dev.ps1 reset
    .\scripts\dev.ps1 sync-skills
    .\scripts\dev.ps1 spec-status
#>
param(
    [Parameter(Position = 0)]
    [ValidateSet('up', 'up-all', 'down', 'down-all', 'status', 'logs', 'reset', 'sync-skills', 'spec-status', 'help')]
    [string]$Action = 'help',

    [Parameter(Position = 1)]
    [string]$Service = ''
)

$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $PSScriptRoot
$EnvFile = Join-Path $RootDir '.env'
$EnvExample = Join-Path $RootDir '.env.example'

function Ensure-EnvFile {
    if (-not (Test-Path $EnvFile)) {
        if (-not (Test-Path $EnvExample)) {
            throw "Khong tim thay .env.example tai $EnvExample"
        }
        Copy-Item $EnvExample $EnvFile
        Write-Host "[OK] Da tao .env tu .env.example" -ForegroundColor Green
    }
}

function Load-DotEnv {
    $map = @{}
    if (Test-Path $EnvFile) {
        Get-Content $EnvFile | ForEach-Object {
            $line = $_.Trim()
            if ($line -and -not $line.StartsWith('#') -and $line.Contains('=')) {
                $idx = $line.IndexOf('=')
                $k = $line.Substring(0, $idx).Trim()
                $v = $line.Substring($idx + 1).Trim()
                $map[$k] = $v
            }
        }
    }
    return $map
}

function Assert-DockerRunning {
    $null = docker info 2>&1
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[LOI] Docker Desktop chua chay hoac chua san sang!" -ForegroundColor Red
        Write-Host " -> Vui long mo Docker Desktop tren Windows, doi trang thai xanh 'Engine running', roi chay lai lenh." -ForegroundColor Yellow
        exit 1
    }
}

function Sync-Skills {
    $src = Join-Path $RootDir '.agents\skills'
    $dst = Join-Path $RootDir '.claude\skills'
    if (-not (Test-Path $src)) {
        throw "Khong tim thay thu muc nguon: $src"
    }
    New-Item -ItemType Directory -Force -Path $dst | Out-Null
    Get-ChildItem -Path $src -Directory | ForEach-Object {
        $targetDir = Join-Path $dst $_.Name
        if (Test-Path $targetDir) {
            Remove-Item -Recurse -Force $targetDir
        }
        Copy-Item -Recurse -Force $_.FullName $targetDir
        Write-Host "  [SYNC] $($_.Name)" -ForegroundColor Cyan
    }
    Write-Host "[OK] Da dong bo skills tu .agents/skills/ sang .claude/skills/" -ForegroundColor Green
}

Push-Location $RootDir
try {
    switch ($Action) {
        'up' {
            Ensure-EnvFile
            Assert-DockerRunning
            Write-Host "[INFO] Khoi dong ha tang AegisChat (5 dich vu + minio-init)..." -ForegroundColor Cyan
            docker compose up -d
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

            $services = @('aegis-postgres', 'aegis-mongo', 'aegis-redis', 'aegis-minio', 'aegis-rabbitmq')
            Write-Host "[INFO] Dang cho healthcheck xanh..." -ForegroundColor Cyan
            $deadline = (Get-Date).AddSeconds(90)
            while ((Get-Date) -lt $deadline) {
                $pending = @()
                foreach ($svc in $services) {
                    $status = docker inspect -f '{{.State.Health.Status}}' $svc 2>$null
                    if ($status -ne 'healthy') { $pending += "$svc($status)" }
                }
                if ($pending.Count -eq 0) { break }
                Start-Sleep -Seconds 3
            }

            Write-Host ""
            docker compose ps
            Write-Host ""
            Write-Host "=== CONG DICH VU AEGISCHAT ===" -ForegroundColor Green
            Write-Host "  PostgreSQL : localhost:15432 (db: aegischat)"
            Write-Host "  MongoDB    : localhost:17017 (db: aegischat)"
            Write-Host "  Redis      : localhost:16379"
            Write-Host "  MinIO API  : http://localhost:19000 | Console: http://localhost:19001"
            Write-Host "  RabbitMQ   : localhost:25672        | UI:      http://localhost:25673"
        }
        'up-all' {
            Ensure-EnvFile
            Assert-DockerRunning
            Write-Host "[INFO] Build va khoi dong tron bo AegisChat (8 dich vu trong Docker)..." -ForegroundColor Cyan
            docker compose --profile app up -d --build
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            Write-Host ""
            docker compose --profile app ps
            Write-Host ""
            Write-Host "=== AEGISCHAT DA SAN SANG ===" -ForegroundColor Green
            Write-Host "  Giao dien web : http://localhost:5174"
            Write-Host "  Backend API   : http://localhost:8088"
            Write-Host "  AI Health     : http://localhost:8090/health"
            Write-Host "  MinIO Console : http://localhost:19001"
            Write-Host "  RabbitMQ UI   : http://localhost:25673"
        }
        'down' {
            Assert-DockerRunning
            docker compose down
        }
        'down-all' {
            Assert-DockerRunning
            docker compose --profile app down
        }
        'reset' {
            Ensure-EnvFile
            Assert-DockerRunning
            Write-Host "[WARN] Xoa toan bo volume va khoi tao lai du lieu mau ban dau..." -ForegroundColor Yellow
            docker compose down -v
            if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
            & $PSCommandPath up
        }
        'logs' {
            Assert-DockerRunning
            if ($Service) {
                docker compose logs -f --tail=100 $Service
            } else {
                docker compose logs -f --tail=50
            }
        }
        'status' {
            Ensure-EnvFile
            Assert-DockerRunning
            $envMap = Load-DotEnv
            $pgUser = if ($envMap['POSTGRES_USER']) { $envMap['POSTGRES_USER'] } else { 'aegis_admin' }
            $pgDb = if ($envMap['POSTGRES_DB']) { $envMap['POSTGRES_DB'] } else { 'aegischat' }
            $mgDb = if ($envMap['MONGO_DB']) { $envMap['MONGO_DB'] } else { 'aegischat' }
            $mgRoot = if ($envMap['MONGO_ROOT_USER']) { $envMap['MONGO_ROOT_USER'] } else { 'aegis_mongo_root' }
            $mgPass = if ($envMap['MONGO_ROOT_PASSWORD']) { $envMap['MONGO_ROOT_PASSWORD'] } else { 'aegis_mongo_root_pass_change_me' }
            $rdPass = if ($envMap['REDIS_PASSWORD']) { $envMap['REDIS_PASSWORD'] } else { 'aegis_redis_pass_change_me' }
            $rmqUser = if ($envMap['RABBITMQ_USER']) { $envMap['RABBITMQ_USER'] } else { 'aegis_rmq' }
            $rmqPass = if ($envMap['RABBITMQ_PASSWORD']) { $envMap['RABBITMQ_PASSWORD'] } else { 'aegis_rmq_pass_change_me' }

            Write-Host "=== 1. DOCKER CONTAINERS ===" -ForegroundColor Cyan
            docker compose ps

            Write-Host "`n=== 2. POSTGRESQL (10 bang + 6 users) ===" -ForegroundColor Cyan
            docker exec aegis-postgres psql -U $pgUser -d $pgDb -t -A -c "SELECT 'Tables=' || count(*) FROM information_schema.tables WHERE table_schema='public';"
            docker exec aegis-postgres psql -U $pgUser -d $pgDb -t -A -c "SELECT 'Users=' || count(*) || ' (MINOR=' || count(*) FILTER (WHERE account_type='MINOR') || ')' FROM users;"

            Write-Host "`n=== 3. MONGODB (chat_messages & indexes) ===" -ForegroundColor Cyan
            docker exec aegis-mongo mongosh -u $mgRoot -p $mgPass --authenticationDatabase admin --quiet --eval "const d=db.getSiblingDB('$mgDb'); print('Indexes=' + d.chat_messages.getIndexes().length + ', SeedDocs=' + d.chat_messages.countDocuments());"

            Write-Host "`n=== 4. REDIS ===" -ForegroundColor Cyan
            docker exec aegis-redis redis-cli -a $rdPass ping

            Write-Host "`n=== 5. MINIO (4 buckets) ===" -ForegroundColor Cyan
            docker exec aegis-minio ls -1 /data | Where-Object { $_ -and ($_ -notmatch '^\.') }

            Write-Host "`n=== 6. RABBITMQ (Exchanges & Queues) ===" -ForegroundColor Cyan
            docker exec aegis-rabbitmq rabbitmqctl list_queues name messages consumers --no-table-headers
            Write-Host "  (RabbitMQ Management UI: http://localhost:25673 | User: $rmqUser)"
        }
        'sync-skills' {
            Sync-Skills
        }
        'spec-status' {
            $specsDir = Join-Path $RootDir 'docs\specs'
            $specFiles = Get-ChildItem -Path $specsDir -Filter '*.md' -Recurse | Where-Object {
                $_.Name -ne 'README.md' -and $_.Name -ne '_TEMPLATE_L2.md'
            } | Sort-Object FullName
            Write-Host "=== TRANG THAI SPEC AEGISCHAT ===" -ForegroundColor Cyan
            foreach ($sf in $specFiles) {
                $lines = Get-Content -Path $sf.FullName -TotalCount 12 -Encoding UTF8
                $rel = $sf.FullName.Substring($RootDir.Length + 1)
                if ($lines.Count -gt 0 -and $lines[0].Trim() -eq '---') {
                    $meta = @{}
                    for ($i = 1; $i -lt $lines.Count; $i++) {
                        if ($lines[$i].Trim() -eq '---') { break }
                        if ($lines[$i] -match '^\s*([a-zA-Z0-9_]+)\s*:\s*([^#]+)') {
                            $meta[$matches[1].Trim()] = $matches[2].Trim()
                        }
                    }
                    $id = if ($meta['id']) { $meta['id'] } else { '?' }
                    $lvl = if ($meta['level']) { $meta['level'] } else { '?' }
                    $own = if ($meta['owner']) { $meta['owner'] } else { '?' }
                    $st = if ($meta['status']) { $meta['status'] } else { 'missing' }
                    $color = if ($st -eq 'approved') { 'Green' } elseif ($st -eq 'draft') { 'Yellow' } else { 'DarkGray' }
                    Write-Host ("  [{0,-6}] {1,-3} {2,-4} {3,-9} {4}" -f $id, $lvl, $own, $st, $rel) -ForegroundColor $color
                } else {
                    Write-Host ("  [NO YAML FRONTMATTER] {0}" -f $rel) -ForegroundColor Red
                }
            }
        }
        default {
            Get-Help $PSCommandPath -Examples
        }
    }
}
finally {
    Pop-Location
}
