# AegisChat v2.1 — Global Agent Rules

> Nguồn quy tắc duy nhất cho cả **Antigravity** (`.agents/skills/`) và **Claude Code** (`CLAUDE.md` → `@AGENTS.md`, `.claude/skills/`).

## 1. Tham số Hệ thống Khóa cứng
- **Runtime khóa cứng (3 máy):**
  - Backend: **Java 25 LTS** (`25.0.4+`) + **Maven 3.9+** + **Spring Boot 4.2.0** (cổng `8088`)
  - AI Service: **Python 3.14** (`3.14.3+`, fallback về `3.11`/`3.12` nếu wheel `torch`/`onnxruntime` chưa hỗ trợ, chạy trong `ai-service/.venv/`) + **FastAPI** + **ONNX Runtime / PyTorch CPU** + **FFmpeg & ffprobe** (cổng `8090`)
  - Frontend: **Node.js 22 LTS** + **React + Vite + TypeScript + TailwindCSS + `shadcn/ui`** (cổng `5174`)
- **Hạ tầng cô lập (Docker):**
  - PostgreSQL 16 (`15432`) • MongoDB 8 (`17017`) • Redis 7 (`16379`)
  - MinIO (`19000` API / `19001` Console) với 4 buckets: `raw-media`, `gradcam-heatmaps`, `video-evidence-frames`, `active-learning`
  - RabbitMQ (`25672` AMQP / `25673` Management UI) với `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue` + DLQ
- **Phân quyền & Bảo vệ theo Độ tuổi / Uy tín:**
  - RBAC: `USER` (kèm `ROOM_OWNER` trong nhóm), `ADMIN`, `SUPER_ADMIN`.
  - Phân loại theo `date_of_birth`: `MINOR` (< 18 tuổi) khóa cứng `personal_shield = LOCKED_STRICT`, chỉ xem `SAFE`, ẩn tuyệt đối nội dung nghi ngờ/`BLOCKED` (`mediaUrl = null`); tự nâng lên `ADULT` + `personal_shield = ON` (*Safe by Default*) khi đủ 18 tuổi (lúc login & `@Scheduled` 00:00). `ADULT` (≥ 18 tuổi) tùy chỉnh `personal_shield` (`ON`/`OFF`), `BLOCKED` luôn chặn tuyệt đối từ Backend.
  - `trust_score` (`0–100`): `< 50` bật Pre-moderation cứng (`PREMOD_HOLD`), `< 20` khóa gửi media.
- **Phạm vi AI & Ràng buộc cứng:**
  - Kiểm duyệt Ảnh & Video bạo lực 4 lớp: `Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault` theo **Plugin Pattern** (`BaseModerationPlugin`).
  - **CẤM** gọi API AI kiểm duyệt bên thứ 3 (OpenAI, Gemini, Sightengine, AWS Rekognition...) trong code chạy hệ thống.
  - Redis chỉ cache hash **`SHA-256`** cho ảnh/video; **KHÔNG** dùng perceptual hash (`dHash`/`pHash`) làm cache cho ảnh sạch để tránh bỏ sót biến thể nguy hiểm.

## 2. Phân vùng Sở hữu ("Đất ai nấy cày" — Không xung đột code)

| Phân hệ | Hải (Trưởng nhóm) | Tâm (Vision & Ảnh) | Nam (Video AI) |
| :--- | :--- | :--- | :--- |
| **`ai-service/`** | `core/`, `xai/`, `retrain/`, `main.py`, `schemas.py`, `requirements.txt` | `vision/` | `video/` |
| **`backend/`** | `config/`, `common/`, `auth/`, `friend/`, `room/`, `trust/`, `admin/`, `sync/`, `pom.xml`, `application.yml` | `media/image/` | `media/video/` |
| **`frontend/src/`** | `components/ui/`, `types/`, `services/`, `pages/`, `components/friends/`, `components/admin/`, `package.json` | `components/chat/image/` | `components/chat/video/` |
| **`docs/` & `dataset/`** | `docs/specs/L1-system/`, `L2-features/hai/`, `L3-tasks/hai-tasks.md`, `HAI_WORKSPACE.md`, `docs/design-system/` | `dataset/`, `L2-features/tam/`, `L3-tasks/tam-tasks.md`, `TAM_WORKSPACE.md` | `L2-features/nam/`, `L3-tasks/nam-tasks.md`, `NAM_WORKSPACE.md` |

- **Luật khóa file nền dùng chung:** `AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/`, `.github/`, `.gitignore`, `.env.example`, `docker-compose.yml`, `infra/`, `scripts/`, `docs/specs/L1-system/`, `pom.xml`, `application.yml`, `common/`, `schemas.py`, `package.json`, `types/` chỉ **Hải** chỉnh sửa và merge. Nếu Tâm/Nam cần đổi hợp đồng DTO/API, phải mở yêu cầu để Hải cập nhật tại L1 trước.
- **Không commit rác / file nặng:** Tuyệt đối không commit `.env`, `*.onnx`, `*.pth`, `*.pt`, ảnh/video trong `dataset/raw/` hay `dataset/videos/`.

## 3. Quy trình Làm việc & Kiểm chứng Bắt buộc
1. **Spec-Driven Development & Vòng đời Spec (`docs/specs/README.md`):**
   - Mọi Spec trong `docs/specs/` bắt buộc có YAML frontmatter (`status: draft | approved | archived`).
   - Spec mới tạo từ `docs/specs/_TEMPLATE_L2.md` luôn bắt đầu ở `status: draft`; chỉ **Hải** duyệt lên `approved`. AI Agent **chỉ được code Spec `status: approved`** và bỏ qua Spec `archived`.
   - Trước khi viết code, đọc lần lượt `docs/specs/L1-system/` → `docs/specs/L2-features/<member>/` → `docs/specs/L3-tasks/<member>-tasks.md`. Code xong cập nhật `[x]` vào L3.
2. **Kiểm chứng & Unit Test trước khi commit:**
   - `backend/`: `mvn test` (JUnit 5 + Mockito)
   - `ai-service/`: `pytest` (trong `.venv`)
   - `frontend/`: `npx tsc --noEmit` và `npm run build`
3. **Danh mục 12 Skills dùng chung (`.agents/skills/` & `.claude/skills/`, đồng bộ bằng `.\scripts\dev.ps1 sync-skills`):**
   - **5 skills quy trình lõi:**
     - `spec-driven-dev`: Quy trình đọc L1 → L2 → L3 → Code đúng vùng → Verify.
     - `code-standards`: Kiến trúc phân tầng, xử lý lỗi tường minh, cấm API AI thứ 3, tuân thủ phân vùng.
     - `code-comment`: Giải thích TẠI SAO & công thức AI, Javadoc / Google Docstring / TSDoc.
     - `frontend-design`: Đọc `docs/design-system/DESIGN_SYSTEM.md` + `references/`, `shadcn/ui` + Messenger/Linear, Anti AI-Slop.
     - `git-commit`: Conventional Commits + kiểm tra `git diff --cached --name-only` chặn commit chéo vùng & file nặng.
   - **7 skills hoạt họa GSAP:** `gsap-core`, `gsap-performance`, `gsap-plugins`, `gsap-react`, `gsap-scrolltrigger`, `gsap-timeline`, `gsap-utils`.
