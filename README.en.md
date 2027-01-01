<div align="center">

# AegisChat

**Real-time messaging platform with CPU-optimized AI image and video moderation**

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

[Overview](#overview) ·
[Screenshots](#screenshots) ·
[Features](#key-features) ·
[Architecture](#architecture) ·
[AI & Evaluation](#ai-model-and-evaluation) ·
[Installation](#installation-and-quick-start) ·
[Technical Reference](#technical-reference) ·
[Roadmap](#roadmap)

</div>

---

## Overview

In real-time messaging applications, violent images and videos are difficult to contain if moderation relies solely on manual user reports or a single static threshold. A threshold that is too strict frequently blocks harmless everyday photos such as food, games, or news, while a threshold that is too lenient allows repeat offenders to slip through.

**AegisChat** is a real-time messaging platform with built-in media moderation across four classes (*Safe, Blood_Gore, Weapon_Threat, Fighting_Assault*). The platform decouples AI inference completely from text messaging through asynchronous queues, combining a CPU-optimized **MobileNetV3-Large** model (ONNX Runtime), dynamic thresholds driven by sender **Trust Score**, server-side media redaction for minor accounts, and **Grad-CAM** heatmaps that help moderators review flagged content transparently.

---

## Screenshots

### Three-Column Chat and Context-Aware Moderation Display

<img src="docs/assets/chat-3col.png" alt="Three-column chat interface with context-aware image moderation" width="100%"/>

Within the three-column chat workspace, safe images render inline so conversations stay uninterrupted. Suspected gore is blocked immediately with an **Appeal** button, while moderate weapon images sent to adult accounts are blurred with an opt-in **View image** control.

### Visual Review with Grad-CAM Heatmaps

<img src="docs/assets/admin-gradcam.png" alt="Admin Portal review queue with Grad-CAM heatmap comparison" width="100%"/>

The Admin Portal allows moderators to claim or unclaim individual tickets to avoid duplicate work. Each ticket displays the original image beside its real Grad-CAM heatmap (`features.16.0`) and a four-class probability chart, making the model's reasoning clear before a final decision is taken.

### AI Model Management and Active Learning Queue

<img src="docs/assets/admin-ai-model.png" alt="Admin Portal AI Model tab and active learning sample queue" width="100%"/>

The AI model dashboard brings together key operational metrics including `Macro-F1`, `FPR`, and pending sample counts. Super administrators can also upload manually labeled images (`ADMIN_UPLOAD`) to prepare curated data for future retraining cycles.

---

## Key Features

### Real-Time Messaging and Account Authentication

AegisChat supports direct (`1-1`) and group conversations complete with inbox folders (`INBOX`, `REQUEST`, `ARCHIVED`, `RESTRICTED`), nicknames, room themes, typing indicators, online presence, and shared tabs for media, files, and links. Users can register via email with a 6-digit OTP verification code (hashed in Redis with a 10-minute TTL) or sign in with Google OAuth 2.0 through a neutral three-step age confirmation flow for new accounts.

### Minor Safety and Dynamic Trust Score

The system enforces distinct protection policies for `MINOR` and `ADULT` accounts. Accounts under 18 remain locked in strict mode while the server strips sensitive URLs (`mediaUrl = null`) for any media not yet verified as safe, automatically transitioning to `ADULT` upon turning 18 while keeping default safety filtering active. Meanwhile, the dynamic **Trust Score** (`0–100`) tightens moderation thresholds as sender trust declines, enables pre-moderation (`PREMOD_HOLD`) below `50`, pauses media uploads (`MEDIA_RESTRICTED`) below `20`, and refunds 100% of deducted points when a false-positive appeal is approved.

### Grad-CAM Review and Active Learning

To keep the moderation queue focused, the platform prioritizes pre-moderated items (`PREMOD_HOLD`) alongside user-initiated appeals and reports. After inspecting flagged items through Grad-CAM overlays, moderators can curate labeled samples to run **Live Head-Retrain** directly on CPU. Every candidate model must clear an automated evaluation gate before replacing the active version, with hot rollback supported through paired weights stored in MinIO.

### Two-Phase Video Moderation

For `MP4` and `WEBM` video uploads (up to `50 MB` and `60 s`), the service runs a two-phase pipeline designed to keep compute costs low. In the first phase, it extracts `I-frame`s, skips static scenes via `Grid Motion Diff 4×4`, and executes batched ONNX Runtime inference. In the second phase, suspicious segments are inspected more closely at `3–4 fps`, saving `.webp` evidence frames with Grad-CAM overlays and plotting violated ranges directly on the video timeline.

---

## Architecture

<img src="docs/assets/architecture.png" alt="AegisChat asynchronous microservices architecture" width="100%"/>

Text messages are routed directly through the backend and WebSocket broker for instant delivery without touching the AI layer. Images and videos are uploaded to MinIO, recorded as `PENDING` in MongoDB, and dispatched into separate RabbitMQ queues (`moderation.image.queue` and `moderation.video.queue`), ensuring long videos never stall single-image moderation.

| Component | Core Technologies | Responsibility | Default Port(s) |
| :--- | :--- | :--- | :--- |
| **Web Application** | React 18, TypeScript, Vite, TailwindCSS, STOMP/SockJS, Google Identity | Three-column chat, Google onboarding, video timeline, and four-tab Admin Portal | `5174` |
| **Backend Service** | Java 25 LTS, Spring Boot 4.2.0, Spring Security, JPA, MongoDB, AMQP, WebSocket | REST API, JWT and Google Auth, dynamic thresholds, `mediaUrl` redaction, and sync | `8088` |
| **AI Service** | Python 3.11–3.14, FastAPI, MobileNetV3-Large, PyTorch, ONNX Runtime, OpenCV, FFmpeg | CPU inference, Grad-CAM (`features.16.0`), two-phase video analysis, and `Live Head-Retrain` | `8090` |
| **PostgreSQL** | PostgreSQL 16 | 10 ACID relational tables covering accounts, rooms, tickets, trust logs, model versions, and audit logs | `15432` |
| **MongoDB** | MongoDB 8 | High-throughput message storage with AI metadata, video analysis, and idempotent sync | `17017` |
| **Redis** | Redis 7 | `SHA-256` raw-score cache, online presence heartbeats, and hashed OTP codes | `16379` |
| **MinIO** | MinIO S3 | Four buckets storing raw media, Grad-CAM heatmaps, video evidence frames, and active-learning samples | `19000` / `19001` |
| **RabbitMQ** | RabbitMQ 3 | Moderation and data-sync queues with dead-letter queues (`moderation.dlq`, `db.sync.dlq`) | `25672` / `25673` |

---

## AI Model and Evaluation

### Model Weights and Dataset

To keep the repository lightweight, model weights and datasets are excluded from Git. They can be downloaded directly from **[AegisChat: Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**:

| Google Drive Artifact | Size | Local Destination | Purpose |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16.82 MB` | `ai-service/models/model_v1.0.onnx` | CPU inference weights packaged in a single file |
| `models/model_v1.0.pth` | `17.07 MB` | `ai-service/models/model_v1.0.pth` | PyTorch checkpoint for Grad-CAM and `Live Head-Retrain` |
| `aegis_dataset.zip` | `492.46 MB` | *(extract outside the repository for training)* | Clean four-class dataset (`4,710` images) |

### Training Dataset (4,710 Images)

The dataset combines RLVS, Roboflow `blood_violence`, Kaggle wound and weapon collections, and challenging safe everyday photos including 250 red-toned foods, 140 kitchen utensils, 100 clean memes, screenshots, and 35 3D game guns. After removing corrupt files, AI-generated images, heavy borders, and 432 near-duplicate pairs (`dHash ≤ 6`), all splits are grouped by `source_group` to prevent leakage across sets, achieving **`0` corrupt files** and **`0` duplicate `SHA-256` hashes**.

| Class | `train` (70%) | `val` (15%) | `golden_test` (15%) | Total |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1,200** |
| `Blood_Gore` | 812 | 174 | 174 | **1,160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1,120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1,230** |
| **Total** | **3,299** | **706** | **705** | **4,710** |

### Evaluation on the Independent Test Set (705 Images)

<img src="docs/assets/golden-test-cm.png" alt="Confusion matrix on 705 independent test images" width="100%"/>

Model `v1.0.0` was trained on Google Colab Pro (`NVIDIA L4 24 GB`) using two-stage transfer learning with `Focal Loss` and `seed = 42`. The best checkpoint was reached at **Epoch 09** with `val_F1 = 0.9517`, before early stopping triggered at Epoch 14.

| Class / Metric | Precision | Recall | F1-Score | Support |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0.9148` | `0.8944` | `0.9045` | 180 |
| `Blood_Gore` | `0.9598` | `0.9598` | `0.9598` | 174 |
| `Weapon_Threat` | `0.9306` | `0.9583` | `0.9443` | 168 |
| `Fighting_Assault` | `0.9560` | `0.9508` | `0.9534` | 183 |
| **Accuracy** | - | - | **`0.9404` (663/705)** | **705** |
| **Macro Average** | `0.9403` | `0.9408` | **`0.9405`** | **705** |

### CPU Inference Performance

<img src="docs/assets/cpu-latency.png" alt="CPU inference latency comparison between PyTorch Eager and ONNX Runtime" width="100%"/>

Exporting the model to ONNX Runtime substantially lowers inference latency on the same local CPU. Single-image inference runs in **`4.80 ms`** (**5.93×** faster than PyTorch eager at `28.46 ms`), with `p95` latency at `6.05 ms` and end-to-end service latency at `13.44 ms`.

| Benchmark | Result | Details |
| :--- | :--- | :--- |
| **PyTorch to ONNX (`batch = 1`)** | `28.46 ms` reduced to **`4.80 ms`** (`5.93×`) | Max probability diff `6.26e-7` |
| **PyTorch to ONNX (`batch = 8`)** | `127.11 ms` reduced to **`71.62 ms`** (`1.77×`) | Average **`8.95 ms`/frame**, max diff `3.49e-6` |
| **Dynamic threshold (weapon `S_viol = 0.6554`)** | `BLURRED` (trust 100/60) to **`BLOCKED`** (trust 35) | Watermelon photo (`0.0019`) stays `SAFE` at every trust level |
| **Two-phase video (4 `golden_test` sequences)** | Static 30s reduced **`30 → 1`** (`96.7%`), weapon 20s reduced **`20 → 4`** (`80.0%`) | Multi-fight 30s caught both segments (`56.7%`), dynamic safe kept `25/25` |
| **`Live Head-Retrain` (CPU)** | **`14.03 s`** per cycle | Verified automatically by the evaluation gate before rollout, hot rollback in **`99.3 ms`** |

### Distinction on Red-Toned Food Photos

<img src="docs/assets/red-bias-test.jpg" alt="Classification results on three red-toned food photos and a cake knife" width="100%"/>

To confirm the model does not rely naively on red color cues or harmless kitchen items, it was evaluated against photos of watermelon, spaghetti with tomato sauce, and a birthday cake with a knife. All three examples were classified accurately as **`Safe`** with confidence above **`99.7%`**.

---

## Installation and Quick Start

If you are running from a **submission `.zip` archive** or setting up for the first time, please see the step-by-step guide in **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)** (Vietnamese).

**Prerequisites:** Docker Desktop running locally, Java 25 LTS with Maven 3.9+, Python 3.11–3.14, and Node.js 22 LTS. FFmpeg and `ffprobe` are optional and needed only for `MP4` or `WEBM` video moderation.

### 1. Start Docker Infrastructure and Create `.env`

```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Latest integrated branch

.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

This script copies `.env.example` to `.env`, launches five infrastructure containers, creates four MinIO buckets with sample media, declares RabbitMQ queues, and seeds 8 demo accounts in PostgreSQL.

### 2. Enable Real AI Inference (Optional)

Download `model_v1.0.onnx` and `model_v1.0.pth` from [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8), place them inside `ai-service/models/`, and update the following setting in `.env`:

```env
AI_INFERENCE_MODE=onnx
```

If you only want to explore the chat interface and messaging workflow without downloading model weights, keep the default `AI_INFERENCE_MODE=mock`.

### 3. Start the Three Application Services

Open three separate PowerShell windows and run the following commands:

```powershell
# Terminal 1: Backend (http://localhost:8088)
cd backend
mvn spring-boot:run

# Terminal 2: AI Service (http://localhost:8090)
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090

# Terminal 3: Frontend (http://localhost:5174)
cd frontend
npm install
npm run dev
```

Once all services are running, open **http://localhost:5174** in your browser and confirm AI readiness at **http://localhost:8090/health** (look for `"mode": "onnx"` and `"modelVersion": "v1.0.0"`). When finished, run `.\scripts\dev.ps1 down` to stop Docker while preserving data, or `.\scripts\dev.ps1 reset` to restore the initial demo seed.

### Demo Accounts

All 8 accounts seeded from `infra/postgres/02-seed.sql` share the password **`Aegis@2026`**:

| Username | Role | Age Tier | Shield | Trust / Status | Suggested Test Scenario |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Threshold config, `ADMIN_UPLOAD`, Retrain/Rollback, and audit logs |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Claiming tickets, Grad-CAM review, and user management |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Standard chat, toggling Personal Shield, and filing appeals |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Group chat and receiver perspective |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Group chat and video upload testing |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Verifying server-side `mediaUrl = null` for under-18 accounts |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Standard member account |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Triggering pre-moderation (`PREMOD_HOLD`) for low trust |

<details>
<summary><b>Key Environment Variables (<code>.env.example</code>)</b></summary>
<br/>

Never commit a real `.env` file to Git.

| Variable | Default | Required | Description |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Yes | Isolated host ports for the three databases |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Yes | MinIO S3 API and management console ports |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Yes | AMQP broker and management UI ports |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Yes | Ports for the three application processes |
| `JWT_SECRET` | *(dev placeholder)* | Yes | JWT signing key (at least `64` characters in production) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Yes | Add tunnel origins (such as `https://*.trycloudflare.com`) for remote demos |
| `AI_INFERENCE_MODE` | `mock` | Yes | Switch to `onnx` after placing `model_v1.0.{onnx,pth}` inside `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(dev placeholder)* | Yes | Internal authentication key for `/internal/v1/*` endpoints |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(empty)* | Optional | 16-character Gmail App Password for real OTP emails |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(empty)* | Optional | Shared OAuth 2.0 Web Client ID with authorized origins configured in Google Cloud Console |

</details>

---

## Technical Reference

### Project Structure

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (Auth, Chat, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Two-Phase Video, Live Retrain)
│   └── models/               # Place model_v1.0.onnx and model_v1.0.pth (git-ignored)
├── frontend/                 # React, Vite, TypeScript, and TailwindCSS
├── infra/                    # Bootstrap scripts for PostgreSQL, MongoDB, RabbitMQ, and MinIO
├── scripts/dev.ps1           # Windows Docker helper (up/down/status/reset)
├── dataset/                  # manifest.csv and data cleaning/evaluation scripts
├── docs/                     # L1–L3 specs, design system, team docs, and README assets
├── docker-compose.yml        # Five core infrastructure services plus minio-init
├── .env.example              # Environment template (copy to .env)
├── HUONG_DAN_SU_DUNG.md      # Step-by-step grading and demo guide (Vietnamese)
├── README.md                 # Vietnamese documentation (default)
├── README.en.md              # English documentation
└── LICENSE                   # MIT License
```

### Tests and Build

```powershell
# Backend: 80/80 JUnit 5 + Mockito tests pass
cd backend; mvn test

# AI Service: 26/26 Pytest tests pass
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend: TypeScript check and production build (2,130 modules, 0 errors)
cd frontend; npx tsc --noEmit; npm run build
```

### Security and Privacy

- **100% local AI inference:** All uploaded images and videos are analyzed inside the local infrastructure and never sent to third-party moderation APIs.
- **Minor protection:** `MINOR` accounts cannot disable their safety shield (`403`), cannot modify `date_of_birth`, and never receive URLs to media that has not been verified `SAFE`. First-time Google sign-ins pass through a neutral age confirmation flow.
- **Upload validation and SSRF defense:** Google avatar imports allow only `https://*.googleusercontent.com`, enforce a `5 MB` cap and magic-byte validation, and require synchronous AI `SAFE` screening.
- **Safe active learning:** Only `ADMIN` and `SUPER_ADMIN` roles can approve or upload training samples. Every candidate model must clear the automated evaluation gate before deployment, with audit logging and fast rollback enabled.

<details>
<summary><b>API Endpoints, RabbitMQ Queues, and WebSocket Channels</b></summary>
<br/>

The full technical contract is documented in [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends and Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media and Appeals:** `POST /api/v1/messages/media` (`202 Accepted`), `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile and Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield` (`403` for `MINOR`), `.../trust-history`
- **Admin and Super Admin:** `/api/v1/admin/tickets/**` (`claim`, `unclaim`, `resolve`), `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI (`X-Internal-Api-Key`):** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`
- **RabbitMQ Queues:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, plus dead-letter queues `moderation.dlq` and `db.sync.dlq`
- **STOMP Channels:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events` (per-recipient URL redaction), `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`

</details>

---

## Roadmap

- [ ] Expand hard-negative everyday samples through active learning to further improve `Safe` precision (`FPR < 5%` target).
- [ ] Expand two-phase video benchmarking across diverse real-world `.mp4` clips decoded with FFmpeg.
- [ ] Add `TextPlugin` (Vietnamese toxic language) and `AudioPlugin` (violent audio cues).
- [ ] Apply `INT8` quantization on ONNX Runtime (`< 5 MB` target) to accelerate `batch = 8` video processing.
- [ ] Add HTTPS deployment, CI/CD pipelines, and Prometheus/Grafana concept-drift monitoring.

---

## Team and License

**Course:** Intelligent Systems Development · Class `D23CQCNPM02-N` · Posts and Telecommunications Institute of Technology (PTIT HCMC)

| Student ID | Name | Primary Focus |
| :--- | :--- | :--- |
| `N23DCCN153` | **Pham Dinh Hai** | Team Lead · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal, and Vision Model `v1.0.0` |
| `N23DCCN189` | **Nguyen Le Hoai Tam** | Vision AI and Image Processing Flow |
| `N23DCCN175` | **Dang Nguyen Hoang Nam** | Video AI and Alert Timeline |

The training dataset was compiled from open academic collections including RLVS, Roboflow `blood_violence`, Kaggle wound, weapon, food, and kitchen utensil datasets, and curated safe everyday photos.

<details>
<summary><b>Internal Engineering Specifications (Specs and Workspaces)</b></summary>
<br/>

- [Repository Rules and Ownership (`AGENTS.md`)](AGENTS.md)
- [L1 / L2 / L3 Specification Index (`docs/specs/README.md`)](docs/specs/README.md)
- [Polyglot Database Design (`L1-02`)](docs/specs/L1-system/02-database-polyglot.md)
- [REST API, RabbitMQ, and STOMP Contract (`L1-03`)](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Member workspaces: [Hai](docs/team/HAI_WORKSPACE.md) · [Tam](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>

Released under the **[MIT License](./LICENSE)**. Upstream datasets retain their respective licenses and are used strictly for academic research and education.
