<div align="center">

# AegisChat

**Real-time messaging platform with CPU-optimized, explainable AI moderation for violent images and videos**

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

[Why AegisChat](#why-aegischat) ·
[Showcase](#visual-showcase) ·
[Architecture](#architecture--polyglot-persistence) ·
[Benchmarks](#dataset-model-v100--benchmarks) ·
[Getting Started](#getting-started) ·
[API Overview](#api-queues--websocket-overview) ·
[Roadmap](#known-limitations--roadmap)

</div>

---

## Table of Contents

- [Why AegisChat?](#why-aegischat)
- [Visual Showcase](#visual-showcase)
- [Key Features](#key-features)
- [Architecture & Polyglot Persistence](#architecture--polyglot-persistence)
- [Dataset, Model v1.0.0 & Benchmarks](#dataset-model-v100--benchmarks)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Environment Variables Reference](#environment-variables-reference)
- [Demo Accounts](#demo-accounts)
- [API, Queues & WebSocket Overview](#api-queues--websocket-overview)
- [Testing & Build Verification](#testing--build-verification)
- [Security, Privacy & Ethics](#security-privacy--ethics)
- [Project Structure](#project-structure)
- [Known Limitations & Roadmap](#known-limitations--roadmap)
- [Team, Acknowledgements & Documentation](#team-acknowledgements--documentation)
- [License](#license)

---

## Why AegisChat?

Moderating violent images and videos inside real-time chat apps involves a painful trade-off:

| Approach | Safety | User Experience | Latency & Cost |
| :--- | :--- | :--- | :--- |
| **Manual reports only** | Reactive — harmful media stays visible until reported | Poor for recipients (especially minors) | Slow human backlog |
| **Static global threshold** | Too strict on harmless red/action media or too lax on repeat offenders | Frequent false blocks or missed abuse | Fixed, ignores user context |
| **AegisChat (Context-Aware AI)** | Server-enforced `MINOR` protection + adaptive thresholds by sender `trust_score` | Text chat stays instant; harmless foods/games stay visible; adults can appeal or unblur | **`4.80 ms` ONNX CPU** (`13.44 ms` end-to-end), async off main chat path |

AegisChat classifies uploaded media into four classes: **`Safe`**, **`Blood_Gore`**, **`Weapon_Threat`**, and **`Fighting_Assault`**.

---

## Visual Showcase

### Three-Column Chat & Tiered Image Moderation
<p align="center">
  <img src="docs/assets/chat-3col.png" alt="Three-column chat interface with tiered image moderation" width="100%"/>
</p>
<sub>Safe media renders inline, suspected gore is blocked with an <b>Appeal</b> button, and moderate weapon/fighting images are blurred for adults with an opt-in reveal toggle.</sub>

### Admin Portal — Side-by-Side Original vs. Grad-CAM Review
<p align="center">
  <img src="docs/assets/admin-gradcam.png" alt="Admin Portal review queue with real Grad-CAM comparison" width="100%"/>
</p>
<sub>Moderators claim or unclaim tickets, compare original media against real Grad-CAM heatmaps (<code>features.16.0</code>), and inspect 4-class probability scores.</sub>

### Admin Portal — AI Model Metrics & <code>ADMIN_UPLOAD</code> Queue
<p align="center">
  <img src="docs/assets/admin-ai-model.png" alt="Admin Portal AI Model tab with ADMIN_UPLOAD queue" width="100%"/>
</p>
<sub>Track live <code>Macro-F1</code>, <code>FPR</code>, and pending samples, and drag-and-drop labeled images to trigger <code>Live Head-Retrain</code>.</sub>

<details>
<summary><b>View AI Diagnostic Evidence</b> (Red-Bias Trap Test, CPU Latency Chart & Real Error Analysis)</summary>
<br/>

<p align="center">
  <img src="docs/assets/red-bias-test.jpg" alt="Red-bias trap test on watermelon, pasta, and birthday cake" width="100%"/><br/>
  <sub><b>Red-Bias Trap Test</b> — Common red-toned foods &amp; cake knife all classified as <code>Safe</code> (&gt; 99.7%)</sub>
</p>

<p align="center">
  <img src="docs/assets/cpu-latency.png" alt="CPU inference latency comparison between PyTorch Eager and ONNX Runtime" width="100%"/><br/>
  <sub><b>CPU Latency Benchmark</b> — ONNX Runtime accelerates single-image inference by <b>5.93×</b> vs. PyTorch eager</sub>
</p>

<p align="center">
  <img src="docs/assets/error-analysis.jpg" alt="Four real Golden Test error cases with Grad-CAM overlays" width="95%"/><br/>
  <sub><b>Error Analysis (Grad-CAM)</b> — Two false positives (game guns, cheering crowd) and two non-graphic false negatives (vector silhouette, blurry night frame)</sub>
</p>

</details>

---

## Key Features

### Real-Time Messaging & Authentication
- Direct (`1-1`) and group chats with Messenger-style folders (`INBOX`, `REQUEST`, `ARCHIVED`, `RESTRICTED`), nicknames, room themes, typing indicators, online presence, shared media/files/links tabs, and browser/chime notifications.
- Dual authentication: email/password with **6-digit OTP verification** (hashed in Redis, 10-minute TTL) and **Google OAuth 2.0** (server-side `idToken` verification).
- **Neutral Age Gate** 3-step full-screen onboarding for new Google accounts — collects date of birth without hinting at the 18+ lock threshold to reduce age spoofing.
- Safe Google avatar import enforcing SSRF domain allowlisting (`*.googleusercontent.com`), `≤ 5 MB` size cap, magic-byte validation, and synchronous AI `SAFE` screening before storing in MinIO.

### Multi-Layer Safety & Context-Aware AI
- **Age-tier protection (`MINOR` / `ADULT`):** Under-18 accounts are locked to `personal_shield = LOCKED_STRICT`; the backend strips sensitive URLs (`mediaUrl = null`) before responding. Accounts auto-upgrade to `ADULT` (`ON` — safe by default) upon turning 18.
- **Dynamic Trust Score (`0–100`):** Thresholds tighten smoothly as a sender's trust drops. Only `Blood_Gore` or low-trust offenders trigger hard `BLOCKED` automatically; moderate `Weapon_Threat` / `Fighting_Assault` images default to `BLURRED` for adults.
- **Escalating controls:** Trust `< 50` (`MONITORED`) enforces AI pre-check (`PREMOD_HOLD`); trust `< 20` (`MEDIA_RESTRICTED`) temporarily disables image/video uploads. False-positive appeals marked safe refund 100% of deducted points.

### Explainable Review (XAI) & Active Learning
- **Selective ticket policy:** Only `PREMOD_HOLD` items and user-initiated appeals/reports (`FALSE_POSITIVE_APPEAL`, `FALSE_NEGATIVE_REPORT`) automatically enter the admin queue, keeping moderator load manageable while server-side `MINOR` filtering remains enforced independently.
- Unified **Admin Portal** with ticket claim/unclaim locks, side-by-side original vs. **Grad-CAM (`features.16.0`)** heatmaps, lightbox zoom, 4-class probability charts, user management (10/page pagination), and audit logs.
- **`Live Head-Retrain` & Rollback:** Curate labeled samples (including manual **`ADMIN_UPLOAD`** images), freeze the MobileNetV3-Large backbone, mix **70% new / 30% core replay**, run the **Golden Test Evaluation Gate** before deployment, and hot-reload or roll back paired `.onnx` + `.pth` weights from MinIO without downtime.

### Two-Phase Video Pipeline
- Validates video uploads (`MP4`/`WEBM`, `≤ 50 MB`, `≤ 60 s` via `ffprobe`).
- **Phase 1:** Extracts `I-frame`s (with fallback sampling when intervals exceed 2 s) and removes static frames via **`Grid Motion Diff 4×4`**, followed by mini-batch ONNX inference.
- **Phase 2:** Zooms into suspicious windows at `3–4 fps` with a temporal sliding window (`W = 3`), supports early stopping on severe violations, saves `.webp` evidence frames + Grad-CAM overlays, and plots violated segments on the chat timeline.

---

## Architecture & Polyglot Persistence

<p align="center">
  <img src="docs/assets/architecture.png" alt="AegisChat asynchronous microservices and polyglot persistence architecture" width="100%"/>
</p>

Text messages bypass AI completely for low latency. Uploaded media streams to MinIO, creates a `PENDING` record in MongoDB, and dispatches a job through RabbitMQ (`moderation.image.queue` or `moderation.video.queue` — separated with prefetch limits so long videos never stall single images).

| Store / Broker | Responsibility | Host Port(s) |
| :--- | :--- | :--- |
| **PostgreSQL 16** | ACID source of truth: 10 relational tables (`users`, `friendships`, `chat_rooms`, `room_members`, `trust_score_logs`, `moderation_tickets`, `training_samples`, `model_versions`, `ai_global_configs`, `audit_logs`) | `15432` |
| **MongoDB 8** | High-throughput `chat_messages` collection (`ai_metadata`, `video_analysis`, `explainability`, `human_review`, idempotent `sync_version`) | `17017` |
| **Redis 7** | Content-addressed `SHA-256` inference cache (raw probabilities only, never trust-dependent actions), online presence heartbeats & OTP hashes | `16379` |
| **MinIO** | S3-compatible storage across 4 buckets: `raw-media`, `gradcam-heatmaps`, `video-evidence-frames`, `active-learning` | `19000` (API) / `19001` (UI) |
| **RabbitMQ** | Async task & polyglot sync queues (`moderation.*`, `db.sync.*`) with dead-letter queues (`moderation.dlq`, `db.sync.dlq`) | `25672` (AMQP) / `25673` (UI) |
| **Spring Boot 4.2** | REST API, JWT & Google Auth, WebSocket STOMP broker, dynamic threshold engine, server-side `mediaUrl` redaction, `@Transactional` review & sync publisher | `8088` |
| **FastAPI AI Service** | ONNX Runtime CPU inference, PyTorch Grad-CAM hook (`features.16.0`), two-phase video worker, synchronous avatar moderation & `Live Head-Retrain` | `8090` |
| **React + Vite** | Three-column chat UI, Google 3-step onboarding, video timeline panel & unified 4-tab Admin Portal | `5174` |

---

## Dataset, Model `v1.0.0` & Benchmarks

### Download Weights & Clean Dataset

Model weights and datasets are excluded from Git and hosted on Google Drive:

> **[AegisChat — Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**

| Artifact | Size | Local Destination | Description |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16.82 MB` | `ai-service/models/model_v1.0.onnx` | Exported CPU inference model (single file, no external `.data`) |
| `models/model_v1.0.pth` | `17.07 MB` | `ai-service/models/model_v1.0.pth` | PyTorch checkpoint for Grad-CAM & `Live Head-Retrain` |
| `aegis_dataset.zip` | `492.46 MB` | *(extract outside repo for training)* | Clean 4-class dataset (`4,710` images) |

### Dataset Distribution (`4,710` Clean Images)

Curated from RLVS, Roboflow `blood_violence`, Kaggle wound/weapon collections, and diverse `Safe` hard negatives (250 red-biased foods/fruits, 140 kitchen utensils, 100 clean memes, screenshots, and 35 3D game guns). Verified: **`0` corrupt files**, **`0` duplicate SHA-256 hashes**, **`0` `source_group` leakage** across splits.

| Class | `train` (70%) | `val` (15%) | `golden_test` (15%) | Total |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1,200** |
| `Blood_Gore` | 812 | 174 | 174 | **1,160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1,120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1,230** |
| **Total** | **3,299** | **706** | **705** | **4,710** |

*Data-Centric AI fixes applied prior to training:* removed 62 DALL-E synthetic images & duplicate archives; auto-cropped heavy black/white borders; capped 2 CCTV gun videos from 81% dominance (lifting `golden_test` gun diversity `14.6% → 36.3%`); moved 35 3D game guns into `Safe`; filtered blur/dark frames & deduplicated 432 near-duplicate `Safe` pairs (`dHash ≤ 6`); grouped all frames by `source_group`.

### Model `v1.0.0` Evaluation (`golden_test`, `705` Images)

<p align="center">
  <img src="docs/assets/golden-test-cm.png" alt="4x4 Confusion Matrix on 705 independent Golden Test images" width="100%"/>
</p>

Trained on Google Colab Pro (`NVIDIA L4 24 GB`, 2-stage transfer learning, `Focal Loss`, `seed = 42`, peak Stage-2 checkpoint at **Epoch 09** with `val_F1 = 0.9517`, early stop at Epoch 14).

| Class / Metric | Precision | Recall | F1-Score | Support |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0.9148` | `0.8944` | `0.9045` | 180 |
| `Blood_Gore` | `0.9598` | `0.9598` | `0.9598` | 174 |
| `Weapon_Threat` | `0.9306` | `0.9583` | `0.9443` | 168 |
| `Fighting_Assault` | `0.9560` | `0.9508` | `0.9534` | 183 |
| **Accuracy** | — | — | **`0.9404` (663/705)** | **705** |
| **Macro Average** | `0.9403` | `0.9408` | **`0.9405`** | **705** |
| **FPR (`Safe`)** | — | — | **`10.56%` (19/180)** | 180 |

### Local CPU Benchmark Summary

| Experiment | Result | Notes |
| :--- | :--- | :--- |
| **PyTorch vs. ONNX (`batch = 1`)** | `28.46 ms` → **`4.80 ms`** (`5.93×`) | `p95: 6.05 ms`, max diff `6.26e-7`, end-to-end **`13.44 ms`** |
| **PyTorch vs. ONNX (`batch = 8`)** | `127.11 ms` → **`71.62 ms`** (`1.77×`) | **`8.95 ms/frame`**, max diff `3.49e-6` |
| **Dynamic Threshold (moderate weapon `S_viol = 0.6554`)** | `BLURRED` (trust 100/60) → **`BLOCKED`** (trust 35) | Red-bias watermelon (`0.0019`) stays `SAFE` at all trust levels |
| **Two-Phase Video Pipeline (`4` controlled `golden_test` sequences)** | Static 30s: **`30 → 1` frame (`96.7%` saved)**; Short weapon 20s: **`20 → 4` (`80.0%`)** | Multi-fight 30s caught both segments (`56.7%` saved); dynamic safe kept `25/25` *(no local FFmpeg `.mp4` run yet)* |
| **`Live Head-Retrain` (12 hard `val` + 5 core replay, CPU)** | **`14.03 s`**, Gate returned `REJECTED_KEEP_CURRENT` | Candidate lowered FPR `10.56% → 9.44%` but dipped Macro-F1 `94.05% → 93.53%`, so Gate blocked regression; **`Rollback` took `99.3 ms`** |

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, TailwindCSS, STOMP/SockJS client, Lucide Icons, Google Identity Services |
| **Backend** | Java 25 LTS, Spring Boot 4.2.0, Spring Security (JWT + OAuth ID token validation), Spring Data JPA & MongoDB, Spring AMQP, Spring WebSocket STOMP, MapStruct, Maven 3.9+ |
| **AI & Computer Vision** | Python 3.11–3.14, FastAPI, Uvicorn, MobileNetV3-Large, PyTorch CPU, ONNX Runtime, OpenCV, Pillow, NumPy, Grad-CAM (`features.16.0`), FFmpeg/ffprobe |
| **Data & Messaging** | PostgreSQL 16, MongoDB 8, Redis 7, MinIO S3, RabbitMQ 3 (with Management UI & DLX/DLQ) |
| **Training & Testing** | Google Colab Pro (`NVIDIA L4 24 GB`), JUnit 5 + Mockito, Pytest, TypeScript compiler (`tsc`) |

---

## Getting Started

> For a beginner-friendly walkthrough designed for grading from a `.zip` package, see **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)** (Vietnamese).

### Prerequisites
- **Docker Desktop** (running)
- **Java 25 LTS** + **Maven 3.9+**
- **Python 3.11–3.14**
- **Node.js 22 LTS**
- **FFmpeg / ffprobe** *(optional — required only for `.mp4` / `.webm` video duration validation & frame extraction)*

### 1. Start Infrastructure & Generate `.env`
```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Latest integrated development branch

.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```
This copies `.env.example` → `.env` (if missing), launches all 5 Docker services, initializes the 4 MinIO buckets with seed media, creates RabbitMQ queues/DLQs, and seeds PostgreSQL with 8 demo accounts.

### 2. Enable Real AI Inference (Optional)
Download `model_v1.0.onnx` and `model_v1.0.pth` from [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8) into `ai-service/models/`, then edit `.env`:
```env
AI_INFERENCE_MODE=onnx
```
*(Leave `AI_INFERENCE_MODE=mock` if you only want to run the chat UI and workflow without downloading model weights.)*

### 3. Run the Three Application Services (3 PowerShell Windows)
```powershell
# Terminal 1 — Backend API & STOMP (http://localhost:8088)
cd backend
mvn spring-boot:run

# Terminal 2 — AI Service (http://localhost:8090)
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090

# Terminal 3 — Frontend Dev Server (http://localhost:5174)
cd frontend
npm install
npm run dev
```

### 4. Verify & Shut Down
- Open **http://localhost:5174** in your browser.
- Check AI readiness at **http://localhost:8090/health** (look for `"mode": "onnx"` and `"modelVersion": "v1.0.0"`).
- Stop Docker services while keeping data: `.\scripts\dev.ps1 down`
- Reset all volumes and re-seed demo data: `.\scripts\dev.ps1 reset`

---

## Environment Variables Reference

Key variables defined in [`.env.example`](./.env.example) (never commit your real `.env`):

| Variable | Default | Required | Description |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Yes | Isolated host ports for local databases |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Yes | MinIO S3 API and web console |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Yes | AMQP broker and management UI |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Yes | Application service ports |
| `JWT_SECRET` | *(dev placeholder)* | Yes | Signing key (`>= 64` chars in production) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Yes | Add tunnel origins (e.g., `https://*.trycloudflare.com`) if demoing remotely |
| `AI_INFERENCE_MODE` | `mock` | Yes | Set to `onnx` after placing `model_v1.0.{onnx,pth}` in `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(dev placeholder)* | Yes | Shared secret for `/internal/v1/*` AI endpoints |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(empty)* | Optional | 16-char Gmail App Password for real OTP email delivery |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(empty)* | Optional | Same OAuth 2.0 Web Client ID; also whitelist your origin in Google Cloud Console |

---

## Demo Accounts

All 8 seeded accounts (`infra/postgres/02-seed.sql`) share the password **`Aegis@2026`**:

| Username | Role | Age Tier | Shield | Trust / Status | Best Used For |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Admin management, AI thresholds, `ADMIN_UPLOAD`, Retrain/Rollback & audit logs |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Claiming tickets, Grad-CAM inspection & user moderation |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Normal chat, toggling Personal Shield & submitting appeals |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Group chat / receiver perspective |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Group chat / video upload testing |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Verifying server-side `mediaUrl = null` protection (`< 18`) |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Standard member account |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Triggering `PREMOD_HOLD` pre-moderation |

---

## API, Queues & WebSocket Overview

Full contract specification: [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

### Main REST Groups
- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends & Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media & Appeals:** `POST /api/v1/messages/media` (`202 Accepted`), `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile & Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield` (`403` for `MINOR`), `.../trust-history`
- **Admin & Super Admin:** `/api/v1/admin/tickets/**` (`claim`, `unclaim`, `resolve`), `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI (`X-Internal-Api-Key`):** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`

### RabbitMQ Queues & STOMP Channels
- **Queues:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, plus dead-letter queues `moderation.dlq` and `db.sync.dlq`.
- **STOMP:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events` (per-recipient URL redaction), `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`.

---

## Testing & Build Verification

```powershell
# Backend — 80/80 JUnit 5 + Mockito tests pass
cd backend; mvn test

# AI Service — 26/26 Pytest tests pass
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend — TypeScript check + production build (2,130 modules, 0 errors)
cd frontend; npx tsc --noEmit; npm run build
```

---

## Security, Privacy & Ethics

- **Local-only inference:** Chat media is processed 100% inside the local stack — never sent to external third-party moderation APIs.
- **Minor safety by design:** `MINOR` accounts cannot disable `personal_shield` (`403 Forbidden`), cannot change `date_of_birth`, and never receive URLs to non-`SAFE` media. New Google sign-ins pass through a **Neutral Age Gate**.
- **SSRF & upload defense:** Google avatar imports allow only `https://*.googleusercontent.com`, enforce `≤ 5 MB` and magic-byte checks, and require synchronous AI `SAFE` classification.
- **Anti-data-poisoning:** Only `ADMIN` / `SUPER_ADMIN` can approve or upload `training_samples`; every retrain candidate must pass the **Golden Test Evaluation Gate** before replacing the active model, with full **audit logging** and fast MinIO rollback.

---

## Project Structure

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (Auth, Chat, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Two-Phase Video, Live Retrain)
│   └── models/               # Local model_v1.0.onnx & model_v1.0.pth (git-ignored)
├── frontend/                 # React + Vite + TypeScript + TailwindCSS
├── infra/                    # PostgreSQL, MongoDB, RabbitMQ, MinIO bootstrap scripts
├── scripts/dev.ps1           # Windows Docker infrastructure helper (up/down/status/reset)
├── dataset/                  # manifest.csv & data cleaning/evaluation scripts
├── docs/                     # L1–L3 specs, design system, team docs & README assets
├── docker-compose.yml        # 5 core infrastructure services + minio-init
├── .env.example              # Environment template (copy to .env)
├── HUONG_DAN_SU_DUNG.md      # Step-by-step grading/demo guide (Vietnamese)
├── README.md                 # Vietnamese documentation (default)
├── README.en.md              # English documentation
└── LICENSE                   # MIT License
```

---

## Known Limitations & Roadmap

- **Current limitations:** `Safe` false positive rate is **`10.56%`** (mostly 3D game guns and dense cheering crowds); moderation currently analyzes visual content only (no Vietnamese hate-speech text or audio analysis yet); two-phase video benchmarks need additional runs on long real-world `.mp4` clips decoded with FFmpeg; Google OAuth over temporary tunnel domains requires adding authorized origins in Google Cloud Console.
- **Planned roadmap:**
  - [ ] Expand hard-negative collection via active learning to lower `Safe` FPR below `5%`.
  - [ ] Run end-to-end FFmpeg benchmarks across diverse real-world `.mp4` videos.
  - [ ] Add `TextPlugin` (Vietnamese toxic language) and `AudioPlugin` (violent audio events) via `BaseModerationPlugin`.
  - [ ] Apply `INT8` post-training quantization on ONNX Runtime (`< 5 MB` target) to speed up `batch = 8` video throughput.
  - [ ] Add HTTPS deployment, CI/CD pipelines, and Prometheus/Grafana drift monitoring.

---

## Team, Acknowledgements & Documentation

**Course:** Intelligent Systems Development · Class `D23CQCNPM02-N` · Posts and Telecommunications Institute of Technology (PTIT HCMC)

| Student ID | Name | Focus |
| :--- | :--- | :--- |
| `N23DCCN153` | **Pham Dinh Hai** | Team Lead · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal & Vision Model `v1.0.0` |
| `N23DCCN189` | **Nguyen Le Hoai Tam** | Vision AI & Image Flow |
| `N23DCCN175` | **Dang Nguyen Hoang Nam** | Video AI & Alert Timeline |

**Dataset Acknowledgements:** Built using open academic/community collections including RLVS, Roboflow `blood_violence`, Kaggle wound/weapon/food/utensil datasets, and curated safe everyday samples.

<details>
<summary><b>Internal Engineering Specs & Team Docs</b></summary>

- [Repository Rules & Ownership (`AGENTS.md`)](AGENTS.md)
- [L1 / L2 / L3 Spec Index (`docs/specs/README.md`)](docs/specs/README.md)
- [Polyglot Database Design (`L1-02`)](docs/specs/L1-system/02-database-polyglot.md)
- [API, RabbitMQ & STOMP Contract (`L1-03`)](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Member workspaces: [Hai](docs/team/HAI_WORKSPACE.md) · [Tam](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>

---

## License

Released under the **[MIT License](./LICENSE)**. Dataset subsets retain their respective upstream licenses and are referenced solely for academic research and educational purposes.
