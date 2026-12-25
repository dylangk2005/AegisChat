# Sổ tay Cá nhân — Hải (Trưởng nhóm: Core, XAI, Active Learning & Quản trị)

> **Vai trò:** Thiết kế lõi hệ thống (Java 25 LTS + Spring Boot 4.2 + FastAPI Core + React UI khung), xây dựng **Grad-CAM**, **Ngưỡng động theo `trust_score` & `MINOR`/`ADULT`**, **Entropy/Margin**, **Live Head-Retrain**, và giữ kỷ luật Git cho cả 3 thành viên.

---

## 1. Bản đồ Công việc của Bạn
- **Specs L2 phụ trách:** `docs/specs/L2-features/hai/` (`F01` → `F05`)
- **Checklist thi công:** [hai-tasks.md](../specs/L3-tasks/hai-tasks.md) (`H-01` → `H-10`)
- **Thư mục sở hữu độc quyền:**
  - `ai-service/`: `core/`, `xai/`, `retrain/`, `main.py`, `schemas.py`, `requirements.txt`
  - `backend/`: `config/`, `common/`, `auth/`, `friend/`, `room/`, `trust/`, `admin/`, `sync/`, `pom.xml`, `application.yml`
  - `frontend/src/`: `components/ui/`, `types/`, `services/`, `pages/`, `components/friends/`, `components/admin/`, `package.json`

---

## 2. Giải thích Nhanh 4 Thuật toán AI bạn phụ trách

### 2.1. Ngưỡng Quyết định Động theo `trust_score` & Tài khoản (`F02`, `F03`)
- **Vì sao cần:** Dùng 1 ngưỡng cố định dễ chặn nhầm ảnh game/tin tức của người dùng bình thường, nhưng lại quá lỏng với người hay spam bạo lực.
- **Cách hoạt động:**
  1. Từ Softmax 4 lớp, tính Điểm Bạo lực Tổng hợp $S_{\text{viol}} \in [0, 1]$ (ưu tiên nặng hơn cho `Blood_Gore` $\times 1.15$ và `Weapon_Threat` $\times 1.10$).
  2. Phía **Người gửi**: nếu `trust_score >= 80`, giữ ngưỡng gốc ($\theta_{\text{blur}} = 0.45$, $\theta_{\text{block}} = 0.80$). Khi `trust_score` tụt trong `[20, 80)`, tự động trừ thêm $\Delta_{\text{trust}} = 0.25 \cdot \frac{80 - T_u}{60}$ để siết chặt hơn. Dưới `50` bật **Pre-moderation cứng (`PREMOD_HOLD`)**, dưới `20` khóa gửi media.
  3. Phía **Người nhận**: `MINOR` (< 18 tuổi) khóa cứng chỉ xem `SAFE` (Backend ép `mediaUrl = null` với mọi ảnh nghi ngờ/`BLOCKED`); `ADULT` tùy chọn `Personal Shield` (`ON`/`OFF`).

### 2.2. Entropy & Margin ("AI tự biết khi nào mình đang phân vân")
- Nếu kết quả là `[Safe: 95%, Blood: 2%, Weapon: 2%, Fighting: 1%]` → AI rất chắc chắn.
- Nếu là `[Safe: 46%, Blood: 43%, Weapon: 7%, Fighting: 4%]` → **Shannon Entropy** chuẩn hóa cao ($H_{\text{norm}} \ge 0.75$) và Margin ranh giới `Safe` vs `Bạo lực` quá sát ($M_{\text{sv}} = |P_{\text{Safe}} - \max_{c \neq \text{Safe}} P_c| \le 0.15$). (Chỉ xét khi $P_{\text{Safe}} \ge 0.20$ để không gắn cờ nhầm ca chắc chắn bạo lực nhưng kề 2 nhãn; và luôn có guard $P_{\text{Safe}} \ge 0.70 \rightarrow$ `SAFE` tránh giữ oan ảnh sạch).
- Hệ thống tự gắn cờ `UNCERTAIN_AUTO_FLAG`, vẽ sẵn Grad-CAM và đẩy lên đầu hàng chờ `ADMIN`.

### 2.3. Grad-CAM ("Kính X-quang soi suy nghĩ của AI")
- Thay vì trả kết quả "hộp đen", Grad-CAM tính gradient từ lớp dự đoán ngược về tầng tích chụm cuối của MobileNetV3 (`features.16.0`), tô đỏ/vàng đúng vùng ảnh (lưỡi dao, vết máu, cảnh ẩu đả) khiến AI ra quyết định và khoanh `activation_bbox`.
- Khi AI đoán sai (ví dụ sốt cà chua thành máu me), `ADMIN` nhìn vùng đỏ trên Grad-CAM sẽ biết ngay lý do để gán lại nhãn chuẩn.

### 2.4. Live Head-Retrain (~15–30s): Backbone Freezing + Experience Replay 70/30 (`F04`)
- **Chống mất thời gian:** Giữ nguyên phần thân mạng MobileNetV3 (đóng băng `requires_grad = False`), chỉ dạy lại lớp phân loại cuối (*Head*) trong 5–10 epoch với **Focal Loss** ($\gamma = 2.0$) — chạy chỉ ~15–30 giây ngay trên laptop trước hội đồng.
- **Chống quên kiến thức cũ (*Catastrophic Forgetting*):** Luôn trộn **70% mẫu khó mới** (Admin vừa duyệt) với **30% Core Replay Buffer** (mẫu gốc ban đầu).
- **An toàn trước khi deploy:** Tự chấm `F1-Macro` và `Recall` tối thiểu từng lớp bạo lực (`>= 0.85`) trên **Golden Test Set** cố định (yêu cầu `>= 10` mẫu mới); chỉ **Hot-Reload** đồng bộ cả `.onnx` và `.pth` sang `v1.1` khi đạt chuẩn, và luôn có nút **Rollback**.

---

## 3. Sổ tay Lệnh Điều hành Nhóm cho Trưởng nhóm (Git & Hạ tầng)

### 3.1. Quản lý nhánh Git & Review PR
```powershell
# 1. Cập nhật CODEOWNERS trước khi push GitHub:
#    Thay @hai-lead, @tam-vision, @nam-video trong .github/CODEOWNERS bằng GitHub username thật.

# 2. Tạo nhánh dev và 3 nhánh làm việc sau khi hoàn thành Bước 6:
git checkout -b dev
git branch feat/hai-core-xai
git branch feat/tam-vision
git branch feat/nam-video

# 3. Khi review PR của Tâm hoặc Nam vào dev:
#    - Kiểm tra đúng quy chuẩn Spring Boot 4.2: `tools.jackson.databind.*`, `@MockitoBean`, `spring-boot-starter-webmvc`.
git fetch origin
git diff dev...origin/feat/tam-vision --stat   # Kiểm tra không chạm nhầm file dùng chung / vùng người khác
git checkout dev
git merge --no-ff origin/feat/tam-vision
```

### 3.2. Lệnh kiểm chứng trước khi chốt merge vào `dev` / `main`
```powershell
# Hạ tầng Docker
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status

# Backend Java 25 LTS
cd backend; mvn test

# AI Service Python 3.14
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend Node 22 LTS
cd frontend; npx tsc --noEmit; npm run build
```
