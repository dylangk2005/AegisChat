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

In real-time messaging apps, violent images and videos are hard to stop in time if moderation depends only on manual reports or a single fixed threshold. A strict threshold often blocks harmless everyday photos, while a loose one lets repeat offenders slip through.

**AegisChat** addresses this by sorting media into four classes: *Safe, Blood_Gore, Weapon_Threat*, and *Fighting_Assault*. Text messages go straight through without waiting for AI, while images and videos are checked in the background to keep chat responsive.

The platform runs lightly on CPU using **MobileNetV3-Large** with **ONNX Runtime**. Protection adapts to each recipient's age and the sender's **Trust Score**, paired with **Grad-CAM** heatmaps (colored regions showing where the AI focuses) for human reviewers.

---

## Screenshots

### Three-Column Chat and Context-Aware Display

<img src="docs/assets/chat-3col.png" alt="Three-column chat interface with context-aware image moderation" width="100%"/>

Inside the three-column chat window, safe images always appear directly so conversations stay smooth.

Suspected gore is blocked immediately with an **Appeal** button. Suspected weapon photos sent to adult accounts are blurred instead, letting recipients click **View image** if they choose to reveal them.

### Visual Review with Grad-CAM Heatmaps

<img src="docs/assets/admin-gradcam.png" alt="Admin Portal review queue with Grad-CAM heatmap comparison" width="100%"/>

Moderators can claim or release each review ticket so two reviewers never work on the same case at once.

Each ticket displays the user's appeal reason, places the video or original photo beside its **Grad-CAM** heatmap (colored regions highlighting where the AI focused), marks flagged timestamps on the timeline, and shows four-class probability scores.

### AI Model Management and Active Learning Queue

<img src="docs/assets/admin-ai-model.png" alt="Admin Portal AI Model tab and active learning sample queue" width="100%"/>

The model dashboard summarizes key metrics including overall accuracy, false-positive rate, and the number of images waiting for the next update.

Super administrators can also upload manually labeled images to build curated training data for future model versions.

---

## Key Features

### Real-Time Messaging and Easy Sign-In

AegisChat supports both direct and group chats with organized inbox folders, custom nicknames, room colors, typing indicators, and online status. Each conversation also includes shared tabs for photos, videos, files, and links.

Users can sign up with an email address and a 6-digit OTP code, or sign in with Google. First-time Google users pass through a neutral date-of-birth step before entering the app.

### Protection for Users Under 18 and Dynamic Trust Score

For accounts under 18, the safety filter stays locked on and the server completely hides links to any image or video that has not been verified as safe. Once a user turns 18, the account moves to the adult tier while keeping default safety filtering enabled.

Every account also carries a **Trust Score** from `0` to `100`. As violations lower the score, the system tightens thresholds, holds new media for review before sending, or temporarily pauses media uploads. Approved false-positive appeals refund all deducted points.

### Visual Review with Grad-CAM and Active Learning

To keep the moderation queue manageable, the system focuses reviewer attention on pre-checked uploads and appeals or reports submitted by users.

After checking a case with Grad-CAM heatmaps, moderators can send verified images into a CPU retraining queue. Every new model must pass an automated quality check before going live, and can roll back to the previous version in milliseconds.

### Two-Step Video Moderation

Instead of scanning every frame and overloading the CPU, the service checks `MP4` and `WEBM` videos (up to `50 MB` and `60 s`) in two lightweight steps.

The first step skims key frames and skips still scenes. The second step looks more closely only at suspicious moments, saves evidence snapshots, and marks flagged timestamps right on the video timeline.

---

## Architecture

<img src="docs/assets/architecture.png" alt="AegisChat asynchronous microservices architecture" width="100%"/>

Text messages travel directly through the backend and WebSocket broker for instant delivery, never touching the AI service.

Images and videos are stored in MinIO first and placed into two separate background queues on RabbitMQ. Keeping image and video queues apart ensures long clips never slow down single-photo moderation.

| Component | Core Stack | Main Role | Default Port(s) |
| :--- | :--- | :--- | :--- |
| **Web App** | React 18, TypeScript, Vite, TailwindCSS | Three-column chat, Google sign-in, video timeline, and Admin Portal | `5174` |
| **Backend Server** | Java 25 LTS, Spring Boot 4.2.0, WebSocket | Auth, chat rooms, dynamic thresholds, link protection, and data sync | `8088` |
| **AI Service** | Python 3.11–3.14, FastAPI, ONNX Runtime, PyTorch | CPU image classification, Grad-CAM heatmaps, two-step video checks, and retraining | `8090` |
| **PostgreSQL** | PostgreSQL 16 | Stores accounts, rooms, review tickets, trust history, model versions, and logs | `15432` |
| **MongoDB** | MongoDB 8 | Stores chat messages and moderation results for each photo or video | `17017` |
| **Redis** | Redis 7 | Caches results for duplicate files, online status, and OTP codes | `16379` |
| **MinIO** | MinIO S3 | Stores raw media, Grad-CAM images, video evidence frames, and training samples | `19000` / `19001` |
| **RabbitMQ** | RabbitMQ 3 | Background queues separating image checks, video checks, and database sync | `25672` / `25673` |

---

## AI Model and Evaluation

### Model Weights and Dataset

Model weights and datasets are stored on Google Drive to keep the Git repository lightweight. Download them from **[AegisChat: Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**.

| Google Drive File | Size | Local Destination | Purpose |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16.82 MB` | `ai-service/models/model_v1.0.onnx` | Optimized model for fast CPU inference |
| `models/model_v1.0.pth` | `17.07 MB` | `ai-service/models/model_v1.0.pth` | Checkpoint used for Grad-CAM and retraining |
| `aegis_dataset.zip` | `492.46 MB` | *(extract outside the repo for training)* | Clean four-class dataset (`4,710` images) |

### Training Dataset (4,710 Images)

The dataset combines open sources such as RLVS, Roboflow, and Kaggle with challenging everyday safe photos including red-toned foods, kitchen tools, clean memes, screenshots, and video game weapons.

Before training, the team removed broken files, AI-generated pictures, and duplicates, then split images by source video so the test set remained completely unseen by the model.

| Class | Training (70%) | Validation (15%) | Independent Test (15%) | Total |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1,200** |
| `Blood_Gore` | 812 | 174 | 174 | **1,160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1,120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1,230** |
| **Total** | **3,299** | **706** | **705** | **4,710** |

### Evaluation on the Independent Test Set (705 Images)

<img src="docs/assets/golden-test-cm.png" alt="Confusion matrix on 705 independent test images" width="100%"/>

Model `v1.0.0` was trained on Google Colab Pro with an `NVIDIA L4 24 GB` GPU, then evaluated on `705` independent images that were never seen during training.

| Class / Metric | Precision | Recall | F1-Score | Images |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0.9148` | `0.8944` | `0.9045` | 180 |
| `Blood_Gore` | `0.9598` | `0.9598` | `0.9598` | 174 |
| `Weapon_Threat` | `0.9306` | `0.9583` | `0.9443` | 168 |
| `Fighting_Assault` | `0.9560` | `0.9508` | `0.9534` | 183 |
| **Accuracy** | - | - | **`0.9404` (663/705)** | **705** |
| **Macro Average** | `0.9403` | `0.9408` | **`0.9405`** | **705** |

### CPU Inference Speed

<img src="docs/assets/cpu-latency.png" alt="CPU inference latency comparison between PyTorch Eager and ONNX Runtime" width="100%"/>

Switching to **ONNX Runtime** reduces single-image inference time on a local CPU from `28.46 ms` to **`4.80 ms`**, which is **5.93× faster** than standard PyTorch.

Including preprocessing and service overhead, each image finishes end to end in **`13.44 ms`**, making the app practical to run on an ordinary laptop without a GPU.

| Benchmark | Key Result | Practical Meaning |
| :--- | :--- | :--- |
| **Single image (`batch = 1`)** | `28.46 ms` down to **`4.80 ms`** (`5.93×`) | Full service round trip in `13.44 ms` on CPU |
| **Video batch (`batch = 8`)** | `127.11 ms` down to **`71.62 ms`** (`1.77×`) | Averages **`8.95 ms`** per frame |
| **Dynamic trust thresholds** | Blurred at high trust, blocked at low trust | Watermelon photo stays safe at every trust level |
| **Two-step video (4 real MP4s via FFmpeg)** | Still 30s reduced **`30 → 1`** (`96.7%`, `1.57×`), weapon 20s reduced **`20 → 3`** (`85.0%`, `1.36×`) | Caught both fight segments (`83.3%`, `1.71×`), dynamic safe clip caused zero false alarms |
| **CPU retraining cycle** | **`14.03 s`** per run | Checked automatically before rollout, hot rollback in **`99.3 ms`** |

### Distinction on Red-Toned Food Photos

<img src="docs/assets/red-bias-test.jpg" alt="Classification results on three red-toned food photos and a cake knife" width="100%"/>

To confirm the model is not fooled by red colors or harmless kitchen tools, it was tested on photos of watermelon, tomato pasta, and a birthday cake with a knife. All three were classified as **`Safe`** with over **`99.7%`** confidence.

---

## Installation and Quick Start

If you are running from a **submission `.zip` archive** or setting up for the first time, follow the step-by-step walkthrough in **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)** (Vietnamese).

### One-Command Docker Launch (Docker Desktop only)

This is the fastest way to run or grade the entire platform. You do not need to install Java, Python, Node.js, or FFmpeg locally.

```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Latest integrated branch

.\scripts\dev.ps1 up-all
# Or: docker compose --profile app up -d --build
```

Once built, open **http://localhost:5174** to start using the app (stop anytime with `.\scripts\dev.ps1 down-all`). To enable real AI inference, place `model_v1.0.onnx` and `model_v1.0.pth` in `ai-service/models/` and set `AI_INFERENCE_MODE=onnx` in `.env`.

### Run Locally for Development

**Requirements:** Docker Desktop running locally, Java 25 LTS with Maven 3.9+, Python 3.11–3.14, and Node.js 22 LTS. FFmpeg is optional and only needed to moderate `MP4` or `WEBM` videos.

### 1. Start Background Services with Docker

```powershell
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```

This creates `.env` from the template, starts five infrastructure containers, prepares MinIO storage buckets, sets up RabbitMQ queues, and seeds 8 demo accounts.

### 2. Enable Real AI Inference (Optional)

Download `model_v1.0.onnx` and `model_v1.0.pth` from [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8) into `ai-service/models/`, then change one line in `.env`:

```env
AI_INFERENCE_MODE=onnx
```

If you only want to try the chat UI and workflow without downloading model weights, keep the default `AI_INFERENCE_MODE=mock`.

### 3. Run the Three Application Services

Open three separate PowerShell windows and run each group of commands:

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

Open **http://localhost:5174** to try the app, and check AI readiness at **http://localhost:8090/health**. When finished, run `.\scripts\dev.ps1 down` to stop Docker while keeping your data, or `.\scripts\dev.ps1 reset` to restore the original demo seed.

### Demo Accounts

All 8 demo accounts share the password **`Aegis@2026`**:

| Username | Role | Age Group | Trust | Suggested Scenario |
| :--- | :--- | :---: | :---: | :--- |
| `superadmin` | Super Admin | Adult | `100` | Adjust thresholds, upload samples, retrain or roll back models, view logs |
| `admin` | Moderator | Adult | `100` | Claim tickets, inspect Grad-CAM heatmaps, and manage users |
| `hai` | Member | Adult | `96` | Everyday chat, safety shield toggle, and filing appeals |
| `tam` | Member | Adult | `98` | Group chat and recipient perspective |
| `nam` | Member | Adult | `94` | Group chat and video upload testing |
| `kid_demo` | Member | Under 18 | `100` | Verify locked strict filtering and hidden unverified media |
| `linh_ngo` | Member | Adult | `90` | Standard member account |
| `spam_demo` | Member | Adult | `42` | Test pre-check hold for low-trust senders |

<details>
<summary><b>View environment variables (<code>.env.example</code>)</b></summary>
<br/>

Never commit a real `.env` file to Git.

| Variable | Default | Required | Description |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Yes | Isolated host ports for the three databases |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Yes | MinIO API and console ports |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Yes | RabbitMQ broker and management UI ports |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Yes | Ports for the three app services |
| `JWT_SECRET` | *(dev placeholder)* | Yes | Token signing key (at least `64` chars in production) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Yes | Add tunnel origins when demoing remotely |
| `AI_INFERENCE_MODE` | `mock` | Yes | Switch to `onnx` after placing both weight files in `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(dev placeholder)* | Yes | Internal key shared between Backend and AI Service |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(empty)* | Optional | 16-char Gmail App Password for real OTP emails |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(empty)* | Optional | OAuth 2.0 Web Client ID for Google Sign-In |

</details>

---

## Technical Reference

### Project Structure

```text
aegischat/
├── backend/                  # Backend service (Spring Boot 4.2)
├── ai-service/               # AI service (FastAPI, ONNX Runtime, Grad-CAM, Video)
│   └── models/               # Place model_v1.0.onnx and model_v1.0.pth here
├── frontend/                 # Web application (React, Vite, TypeScript)
├── infra/                    # Database and queue initialization scripts
├── scripts/dev.ps1           # Windows Docker helper script
├── dataset/                  # Dataset index and preparation scripts
├── docs/                     # System docs, plain glossary, and README images
├── docker-compose.yml        # Five core infrastructure services in Docker
├── .env.example              # Environment configuration template
├── HUONG_DAN_SU_DUNG.md      # Step-by-step guide for running from a .zip file
├── README.md                 # Vietnamese documentation (default)
├── README.en.md              # English documentation
└── LICENSE                   # MIT License
```

### Tests and Build

```powershell
# Backend: 80/80 JUnit 5 tests pass
cd backend; mvn test

# AI Service: 26/26 Pytest tests pass
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend: type check and production build (2,130 modules, 0 errors)
cd frontend; npx tsc --noEmit; npm run build
```

### Security and Privacy

- **Local-only AI:** Images and videos are analyzed strictly inside your own stack and never sent to third-party moderation APIs.
- **Under-18 protection:** Minor accounts cannot disable their safety shield, cannot change their date of birth, and never receive links to unverified media.
- **Safe avatar imports:** Google avatar imports allow only official Google image hosts, validate real file types (`≤ 5 MB`), and pass AI safety screening before saving.
- **Protected model updates:** Only administrators can approve or upload training samples, and every new model must clear an automated check before replacing the active version.

<details>
<summary><b>API Endpoints, RabbitMQ Queues, and WebSocket Channels</b></summary>
<br/>

Full technical contract: [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends and Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media and Appeals:** `POST /api/v1/messages/media`, `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile and Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield`, `.../trust-history`
- **Admin:** `/api/v1/admin/tickets/**`, `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI:** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`
- **RabbitMQ Queues:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue`, `moderation.dlq`, `db.sync.dlq`
- **STOMP Channels:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events`, `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`

</details>

---

## Roadmap

- [ ] Expand everyday hard-negative samples through active learning to lower false positives below `5%`.
- [ ] Run broader two-step video checks on real-world `.mp4` recordings.
- [ ] Add modules for Vietnamese toxic text and violent audio detection.
- [ ] Quantize the model to `INT8` (target under `5 MB`) for faster batched video analysis.
- [ ] Add HTTPS deployment, CI/CD automation, and model stability monitoring.

---

## Team and License

**Course:** Intelligent Systems Development · Class `D23CQCNPM02-N` · Posts and Telecommunications Institute of Technology (PTIT HCMC)

| Student ID | Name | Main Responsibility |
| :--- | :--- | :--- |
| `N23DCCN153` | **Pham Dinh Hai** | Team Lead · Backend Core, Google Sign-In, Grad-CAM, Retraining, Admin Portal, and Image Model `v1.0.0` |
| `N23DCCN189` | **Nguyen Le Hoai Tam** | Image AI and photo moderation workflow |
| `N23DCCN175` | **Dang Nguyen Hoang Nam** | Video AI and alert timeline |

Training data was curated from open academic sources including RLVS, Roboflow, public Kaggle collections, and clean everyday photos.

For step-by-step setup or deeper internal docs, see the **[Usage Guide](./HUONG_DAN_SU_DUNG.md)** (Vietnamese) and the **[Documentation Portal (`docs/README.md`)](./docs/README.md)**.

Released under the **[MIT License](./LICENSE)**. Upstream datasets retain their respective licenses and are used strictly for academic study and research.
