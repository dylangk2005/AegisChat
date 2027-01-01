<div align="center">

# AegisChat

**Real-time messaging with built-in AI moderation for violent images and videos — runs fast on CPU and highlights suspicious regions with Grad-CAM.**

[Tiếng Việt](./README.md) | **English**

<br/>

![Java](https://img.shields.io/badge/Java-25_LTS-007396?style=flat-square&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-4.2.0-6DB33F?style=flat-square&logo=springboot&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.11–3.14-3776AB?style=flat-square&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-ONNX_Runtime-009688?style=flat-square&logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-Vite_%2B_TypeScript-2563EB?style=flat-square&logo=react&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)
![Tests](https://img.shields.io/badge/Tests-80_JUnit_%7C_26_Pytest-16A34A?style=flat-square)
![License](https://img.shields.io/badge/License-MIT-0F172A?style=flat-square)

<br/>

<img src="docs/assets/landing.png" alt="AegisChat Landing Page" width="100%"/>

<br/>

[Screenshots](#screenshots) ·
[Features](#key-features) ·
[Architecture](#architecture) ·
[AI & Benchmarks](#ai-model--benchmarks) ·
[Quick Start](#quick-start) ·
[For Developers](#for-developers) ·
[Roadmap](#roadmap)

</div>

---

Waiting for user reports lets harmful media linger in chat; relying on a single static threshold either blocks harmless everyday photos or lets repeat offenders slip through. **AegisChat** takes a practical middle ground:

- **Instant text chat** — image and video checks run asynchronously in background queues so messages are never delayed by AI.
- **Context-aware actions** — media is sorted into four classes (`Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`) and handled differently based on **recipient age** and **sender trust score**.
- **Lightweight and transparent** — **MobileNetV3-Large** runs on CPU via ONNX Runtime (`4.80 ms` per single image) and shows **Grad-CAM** heatmaps so moderators can see exactly what triggered a flag.

---

## Screenshots

### Three-Column Chat & Tiered Image Filtering

<img src="docs/assets/chat-3col.png" alt="Three-column chat interface with tiered image moderation" width="100%"/>

Safe images render inline. Suspected gore is blocked with an **Appeal** button, while moderate weapon images are blurred for adults with an opt-in **View image** toggle.

### Admin Portal — Original vs. Grad-CAM Review

<img src="docs/assets/admin-gradcam.png" alt="Admin Portal review queue with Grad-CAM comparison" width="100%"/>

Moderators claim or unclaim tickets, compare original images side by side with real Grad-CAM heatmaps (`features.16.0`), and inspect probability scores across all four classes.

### Admin Portal — AI Model Monitoring & Sample Uploads

<img src="docs/assets/admin-ai-model.png" alt="Admin Portal AI Model tab and pending sample queue" width="100%"/>

Track live `Macro-F1`, `FPR`, and pending sample counts, and drag-and-drop labeled images (`ADMIN_UPLOAD`) ahead of the next retraining cycle.

---

## Key Features

- **Chat & authentication:** Direct (`1-1`) and group chats with inbox folders (`INBOX`, `REQUEST`, `ARCHIVED`, `RESTRICTED`), nicknames, room themes, typing indicators, online presence, and shared media/files/links tabs. Supports email + 6-digit OTP (Redis, 10-min TTL) and Google OAuth 2.0 with a neutral 3-step age onboarding flow.
- **Multi-layer safety:** Accounts under 18 (`MINOR`) stay locked in strict mode — the server strips sensitive URLs (`mediaUrl = null`) before responding. Users automatically upgrade to `ADULT` (shield stays `ON` by default) when turning 18.
- **Dynamic trust score (`0–100`):** Lower sender trust automatically tightens moderation thresholds. Below `50` (`MONITORED`), media waits for pre-moderation; below `20` (`MEDIA_RESTRICTED`), media uploads pause temporarily. Approved appeals refund 100% of deducted points.
- **Focused moderation queue & live updates:** The admin queue prioritizes pre-moderated items (`PREMOD_HOLD`) and user-submitted appeals or reports. Admins can curate samples, run `Live Head-Retrain` on CPU behind an automatic evaluation gate, and roll back model pairs on MinIO in milliseconds.
- **Two-step video filtering:** Accepts `MP4`/`WEBM` (`≤ 50 MB`, `≤ 60 s`). Step 1 extracts `I-frame`s, skips static scenes via `Grid Motion Diff 4×4`, and runs batched ONNX inference; step 2 inspects suspicious windows at `3–4 fps`, saves `.webp` evidence frames with Grad-CAM, and marks violated ranges on the video timeline.

---

## Architecture

<img src="docs/assets/architecture.png" alt="AegisChat asynchronous microservices architecture" width="100%"/>

Text messages skip AI entirely. Images and videos upload to MinIO, create a `PENDING` record in MongoDB, and dispatch into separate RabbitMQ queues (`moderation.image.queue` and `moderation.video.queue`) so long videos never stall single images.

| Component | Stack | Role | Default Port(s) |
| :--- | :--- | :--- | :--- |
| **Web App** | React 18, TypeScript, Vite, TailwindCSS, STOMP/SockJS, Google Identity | 3-column chat, Google onboarding, video timeline & 4-tab Admin Portal | `5174` |
| **Backend** | Java 25 LTS, Spring Boot 4.2.0, Spring Security, JPA, MongoDB, AMQP, WebSocket | REST API, JWT & Google Auth, dynamic thresholds, `mediaUrl` redaction & sync | `8088` |
| **AI Service** | Python 3.11–3.14, FastAPI, MobileNetV3-Large, PyTorch, ONNX Runtime, OpenCV, FFmpeg | CPU inference, Grad-CAM (`features.16.0`), two-step video & `Live Head-Retrain` | `8090` |
| **PostgreSQL** | PostgreSQL 16 | 10 ACID tables (users, rooms, tickets, trust logs, model versions, audit logs) | `15432` |
| **MongoDB** | MongoDB 8 | High-throughput messages with AI metadata, video results & idempotent sync | `17017` |
| **Redis** | Redis 7 | `SHA-256` raw-score cache, online presence heartbeats & hashed OTPs | `16379` |
| **MinIO** | MinIO S3 | 4 buckets: raw media, Grad-CAM heatmaps, video evidence & active-learning samples | `19000` / `19001` |
| **RabbitMQ** | RabbitMQ 3 | Moderation & sync queues with dead-letter queues (`moderation.dlq`, `db.sync.dlq`) | `25672` / `25673` |

---

## AI Model & Benchmarks

### Weights & Dataset Download

Model weights and datasets are excluded from Git. Download them from **[AegisChat — Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**:

| Artifact | Size | Local Destination | Description |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16.82 MB` | `ai-service/models/model_v1.0.onnx` | CPU inference weights (single file) |
| `models/model_v1.0.pth` | `17.07 MB` | `ai-service/models/model_v1.0.pth` | PyTorch checkpoint for Grad-CAM & `Live Head-Retrain` |
| `aegis_dataset.zip` | `492.46 MB` | *(extract outside repo for training)* | Clean 4-class dataset (`4,710` images) |

### Clean Dataset (`4,710` Images)

Built from RLVS, Roboflow `blood_violence`, Kaggle wound/weapon collections, and challenging safe everyday photos (250 red-toned foods, 140 kitchen utensils, 100 clean memes, screenshots, and 35 3D game guns). After removing corrupt files, synthetic AI images, heavy borders, and 432 near-duplicate pairs (`dHash ≤ 6`), splits are grouped by `source_group` to prevent leakage — **`0` corrupt files** and **`0` duplicate `SHA-256` hashes**.

| Class | `train` (70%) | `val` (15%) | `golden_test` (15%) | Total |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1,200** |
| `Blood_Gore` | 812 | 174 | 174 | **1,160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1,120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1,230** |
| **Total** | **3,299** | **706** | **705** | **4,710** |

### Model `v1.0.0` Evaluation (`705` Test Images)

<img src="docs/assets/golden-test-cm.png" alt="4x4 confusion matrix on 705 independent Golden Test images" width="100%"/>

Trained on Google Colab Pro (`NVIDIA L4 24 GB`, 2-stage transfer learning, `Focal Loss`, `seed = 42`, best checkpoint at **Epoch 09** with `val_F1 = 0.9517`, early stop at Epoch 14).

| Class / Metric | Precision | Recall | F1-Score | Support |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0.9148` | `0.8944` | `0.9045` | 180 |
| `Blood_Gore` | `0.9598` | `0.9598` | `0.9598` | 174 |
| `Weapon_Threat` | `0.9306` | `0.9583` | `0.9443` | 168 |
| `Fighting_Assault` | `0.9560` | `0.9508` | `0.9534` | 183 |
| **Accuracy** | — | — | **`0.9404` (663/705)** | **705** |
| **Macro Average** | `0.9403` | `0.9408` | **`0.9405`** | **705** |

### CPU Inference Speed

<img src="docs/assets/cpu-latency.png" alt="CPU inference latency comparison between PyTorch Eager and ONNX Runtime" width="100%"/>

ONNX Runtime speeds up single-image inference by **5.93×** compared to eager PyTorch on the same local CPU (`4.80 ms` vs. `28.46 ms`, `p95: 6.05 ms`, `13.44 ms` end-to-end).

| Benchmark | Result | Details |
| :--- | :--- | :--- |
| **PyTorch → ONNX (`batch = 1`)** | `28.46 ms` → **`4.80 ms`** (`5.93×`) | Max probability diff `6.26e-7` |
| **PyTorch → ONNX (`batch = 8`)** | `127.11 ms` → **`71.62 ms`** (`1.77×`) | **`8.95 ms`/frame**, max diff `3.49e-6` |
| **Dynamic threshold (weapon `S_viol = 0.6554`)** | `BLURRED` (trust 100/60) → **`BLOCKED`** (trust 35) | Watermelon (`0.0019`) stays `SAFE` at every trust level |
| **Two-step video (4 `golden_test` sequences)** | Static 30s: **`30 → 1`** (`96.7%`); weapon 20s: **`20 → 4`** (`80.0%`) | Multi-fight 30s caught both (`56.7%`); dynamic safe kept `25/25` |
| **`Live Head-Retrain` (CPU)** | **`14.03 s`** / cycle | Checked by the evaluation gate before rollout; hot rollback in **`99.3 ms`** |

### Red-Color Bias Check

<img src="docs/assets/red-bias-test.jpg" alt="Red-color bias check on watermelon, pasta, and birthday cake" width="100%"/>

All three red-toned food photos and the cake knife classify cleanly as **`Safe` (`> 99.7%`)**, avoiding false gore or weapon flags.

---

## Quick Start

> For a beginner-friendly walkthrough designed for grading from a `.zip` package, see **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)** (Vietnamese).

**Prerequisites:** Docker Desktop (running), Java 25 LTS + Maven 3.9+, Python 3.11–3.14, Node.js 22 LTS *(optional: FFmpeg/ffprobe for `.mp4`/`.webm` video checks)*.

### 1. Start Docker Infrastructure & Create `.env`

```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Latest integrated branch

.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

This copies `.env.example` → `.env`, launches 5 infrastructure containers, initializes 4 MinIO buckets with sample media, declares RabbitMQ queues, and seeds 8 demo accounts.

### 2. Enable Real AI Inference (Optional)

Download `model_v1.0.onnx` and `model_v1.0.pth` from [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8) into `ai-service/models/`, then update `.env`:

```env
AI_INFERENCE_MODE=onnx
```

*(Keep the default `AI_INFERENCE_MODE=mock` if you only want to test the chat UI without downloading model weights.)*

### 3. Start the Three App Services (3 PowerShell Windows)

```powershell
# Terminal 1 — Backend (http://localhost:8088)
cd backend
mvn spring-boot:run

# Terminal 2 — AI Service (http://localhost:8090)
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090

# Terminal 3 — Frontend (http://localhost:5174)
cd frontend
npm install
npm run dev
```

Open **http://localhost:5174** in your browser, or verify AI status at **http://localhost:8090/health** (`"mode": "onnx"`, `"modelVersion": "v1.0.0"`). Stop Docker with `.\scripts\dev.ps1 down` (keeps data) or `.\scripts\dev.ps1 reset` (fresh seed).

### Demo Accounts

All 8 seeded accounts (`infra/postgres/02-seed.sql`) share the password **`Aegis@2026`**:

| Username | Role | Age Tier | Shield | Trust / Status | Best Used For |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Thresholds, `ADMIN_UPLOAD`, Retrain/Rollback & audit logs |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Claiming tickets, Grad-CAM review & user management |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Normal chat, toggling shield & filing appeals |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Group chat / receiver view |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Group chat / video upload |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Testing server-side `mediaUrl = null` (`< 18`) |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Standard member account |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Triggering pre-moderation (`PREMOD_HOLD`) |

<details>
<summary><b>Show key environment variables (<code>.env.example</code>)</b></summary>
<br/>

Never commit your real `.env` file.

| Variable | Default | Required | Description |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Yes | Isolated host ports for local databases |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Yes | MinIO S3 API and web console |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Yes | AMQP broker and management UI |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Yes | Application service ports |
| `JWT_SECRET` | *(dev placeholder)* | Yes | Signing key (`>= 64` chars in production) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Yes | Add tunnel origins (e.g., `https://*.trycloudflare.com`) for remote demos |
| `AI_INFERENCE_MODE` | `mock` | Yes | Set to `onnx` after placing `model_v1.0.{onnx,pth}` in `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(dev placeholder)* | Yes | Shared secret for `/internal/v1/*` AI endpoints |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(empty)* | Optional | 16-char Gmail App Password for real OTP email delivery |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(empty)* | Optional | Same OAuth 2.0 Web Client ID; whitelist your origin in Google Cloud Console |

</details>

---

## For Developers

### Project Structure

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (Auth, Chat, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Two-Step Video, Live Retrain)
│   └── models/               # Place model_v1.0.onnx & model_v1.0.pth (git-ignored)
├── frontend/                 # React + Vite + TypeScript + TailwindCSS
├── infra/                    # PostgreSQL, MongoDB, RabbitMQ, MinIO bootstrap scripts
├── scripts/dev.ps1           # Windows Docker helper (up/down/status/reset)
├── dataset/                  # manifest.csv & data cleaning/evaluation scripts
├── docs/                     # L1–L3 specs, design system, team docs & README assets
├── docker-compose.yml        # 5 core infrastructure services + minio-init
├── .env.example              # Environment template (copy to .env)
├── HUONG_DAN_SU_DUNG.md      # Step-by-step grading/demo guide (Vietnamese)
├── README.md                 # Vietnamese documentation (default)
├── README.en.md              # English documentation
└── LICENSE                   # MIT License
```

### Tests & Build

```powershell
# Backend — 80/80 JUnit 5 + Mockito pass
cd backend; mvn test

# AI Service — 26/26 Pytest pass
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend — TypeScript check & production build (2,130 modules, 0 errors)
cd frontend; npx tsc --noEmit; npm run build
```

### Security & Privacy

- **100% local AI:** Chat media never leaves your stack for third-party moderation APIs.
- **Minor safety:** `MINOR` accounts cannot disable their shield (`403`), cannot edit `date_of_birth`, and never receive URLs to non-`SAFE` media. New Google accounts pass through a neutral age gate.
- **Upload & SSRF defense:** Google avatar imports allow only `https://*.googleusercontent.com`, enforce `≤ 5 MB` and magic-byte checks, and require synchronous AI `SAFE` screening.
- **Safe retraining:** Only `ADMIN` / `SUPER_ADMIN` can approve or upload training samples; every candidate model must clear the evaluation gate before rollout, with audit logging and quick rollback.

<details>
<summary><b>API endpoints, RabbitMQ queues &amp; STOMP channels</b></summary>
<br/>

Full contract specification: [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends & Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media & Appeals:** `POST /api/v1/messages/media` (`202 Accepted`), `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile & Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield` (`403` for `MINOR`), `.../trust-history`
- **Admin & Super Admin:** `/api/v1/admin/tickets/**` (`claim`, `unclaim`, `resolve`), `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI (`X-Internal-Api-Key`):** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`
- **RabbitMQ Queues:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, plus `moderation.dlq` and `db.sync.dlq`
- **STOMP:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events` (per-recipient URL redaction), `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`

</details>

---

## Roadmap

- [ ] Expand safe hard-negative samples via active learning to keep improving `Safe` precision (`FPR < 5%` target).
- [ ] Run broader two-step video tests across real-world `.mp4` clips decoded with FFmpeg.
- [ ] Add `TextPlugin` (Vietnamese toxic language) and `AudioPlugin` (violent audio cues).
- [ ] Apply `INT8` quantization on ONNX Runtime (`< 5 MB` target) to speed up `batch = 8` video processing.
- [ ] Add HTTPS deployment, CI/CD pipelines, and Prometheus/Grafana drift monitoring.

---

## Team & License

**Course:** Intelligent Systems Development · Class `D23CQCNPM02-N` · Posts and Telecommunications Institute of Technology (PTIT HCMC)

| Student ID | Name | Focus |
| :--- | :--- | :--- |
| `N23DCCN153` | **Pham Dinh Hai** | Team Lead · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal & Vision Model `v1.0.0` |
| `N23DCCN189` | **Nguyen Le Hoai Tam** | Vision AI & Image Flow |
| `N23DCCN175` | **Dang Nguyen Hoang Nam** | Video AI & Alert Timeline |

Training data was curated from open academic datasets: RLVS, Roboflow `blood_violence`, Kaggle wound/weapon/food/utensil collections, and safe everyday photos.

<details>
<summary><b>Internal Engineering Specs &amp; Team Docs</b></summary>
<br/>

- [Repository Rules & Ownership (`AGENTS.md`)](AGENTS.md)
- [L1 / L2 / L3 Spec Index (`docs/specs/README.md`)](docs/specs/README.md)
- [Polyglot Database Design (`L1-02`)](docs/specs/L1-system/02-database-polyglot.md)
- [API, RabbitMQ & STOMP Contract (`L1-03`)](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Member workspaces: [Hai](docs/team/HAI_WORKSPACE.md) · [Tam](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>

Released under the **[MIT License](./LICENSE)**. Upstream datasets retain their respective licenses and are used strictly for academic research and education.
