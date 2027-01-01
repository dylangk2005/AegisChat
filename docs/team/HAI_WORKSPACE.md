# Sổ tay Cá nhân: Hải (Trưởng nhóm)

**Phạm vi phụ trách:** Lõi hệ thống (Java 25 LTS, Spring Boot 4.2, FastAPI Core, khung giao diện React), bản đồ nhiệt **Grad-CAM**, ngưỡng lọc động theo Điểm Uy Tín và độ tuổi, cơ chế phát hiện ca AI phân vân, học lại nhanh trên CPU và quản lý Git cho cả nhóm.

---

## 1. Bản đồ công việc

- **Tài liệu đặc tả L2:** `docs/specs/L2-features/hai/` (`F01` → `F05`)
- **Danh sách đầu việc L3:** [hai-tasks.md](../specs/L3-tasks/hai-tasks.md) (`H-01` → `H-10`)
- **Thư mục sở hữu riêng:**
  - `ai-service/`: `core/`, `xai/`, `retrain/`, `main.py`, `schemas.py`, `requirements.txt`
  - `backend/`: `config/`, `common/`, `auth/`, `friend/`, `room/`, `trust/`, `admin/`, `sync/`, `pom.xml`, `application.yml`
  - `frontend/src/`: `components/ui/`, `types/`, `services/`, `pages/`, `components/friends/`, `components/admin/`, `package.json`

---

## 2. Giải thích dễ hiểu 4 cơ chế AI phụ trách

### 2.1. Ngưỡng quyết định động theo Điểm Uy Tín và độ tuổi (`F02`, `F03`)

Nếu chỉ dùng một ngưỡng lọc cố định, hệ thống rất dễ chặn nhầm ảnh đời thường của người dùng tốt nhưng lại quá lỏng với tài khoản hay gửi nội dung vi phạm.

Để khắc phục, cơ chế ngưỡng động hoạt động theo ba bước:

1. Từ xác suất bốn lớp, tính **điểm rủi ro tổng hợp** `S_viol` trong khoảng `[0, 1]` (ưu tiên nặng hơn cho `Blood_Gore × 1,15` và `Weapon_Threat × 1,10`).
2. Với **người gửi**, nếu `trust_score ≥ 80` thì giữ ngưỡng gốc (`θ_blur = 0,45`, `θ_block = 0,80`). Khi điểm giảm trong khoảng `[20, 80)`, hệ thống tự trừ thêm `Δ_trust = 0,25 × (80 - T_u) / 60` để siết chặt dần. Dưới `50` điểm sẽ giữ ảnh kiểm tra trước (`PREMOD_HOLD`), dưới `20` điểm tạm khóa gửi ảnh và video.
3. Với **người nhận**, tài khoản dưới 18 tuổi (`MINOR`) luôn chỉ xem ảnh an toàn (máy chủ trả `mediaUrl = null` với mọi ảnh nghi ngờ). Người lớn (`ADULT`) có thể tự bật hoặc tắt lá chắn cá nhân.

### 2.2. Phát hiện lúc AI đang phân vân (Entropy và Margin)

Khi mô hình dự đoán `[Safe: 95%, Blood: 2%, Weapon: 2%, Fighting: 1%]`, kết quả rất rõ ràng.

Nhưng nếu xác suất là `[Safe: 46%, Blood: 43%, Weapon: 7%, Fighting: 4%]`, mô hình đang rất lưỡng lự. Hệ thống đo điều này bằng **độ phân tán chuẩn hóa** (`H_norm ≥ 0,75`) và **khoảng cách giữa lớp Safe với lớp vi phạm cao nhất** (`M_sv = |P_Safe - max(P_vi_pham)| ≤ 0,15`).

Chỉ xét cờ phân vân khi `P_Safe ≥ 0,20` để tránh gắn nhầm những ca chắc chắn vi phạm. Đồng thời luôn giữ chốt `P_Safe ≥ 0,70 → SAFE` để không làm phiền người dùng bằng việc giữ oan ảnh sạch.

### 2.3. Bản đồ nhiệt Grad-CAM (giải thích quyết định của AI)

Thay vì chỉ trả về một nhãn cứng nhắc, **Grad-CAM** tính ngược từ kết quả dự đoán về tầng tích chập cuối của MobileNetV3 (`features.16.0`), rồi tô màu đỏ và vàng lên đúng vùng ảnh khiến AI chú ý (như lưỡi dao, vết máu hoặc cảnh xô xát).

Nhờ đó, khi mô hình đoán nhầm (chẳng hạn sốt cà chua bị nhìn nhầm thành máu), kiểm duyệt viên chỉ cần nhìn vào vùng tô màu là hiểu ngay lý do để gán lại nhãn đúng.

### 2.4. Học lại nhanh trên CPU (`Live Head-Retrain`, `F04`)

Thay vì huấn luyện lại toàn bộ mạng mất nhiều thời gian, hệ thống đóng băng phần thân MobileNetV3 (`requires_grad = False`) và chỉ cập nhật lớp phân loại cuối. Mỗi chu kỳ chạy ngay trên CPU máy cá nhân trong khoảng `14–30 giây` (đo thực tế cục bộ đạt `14,03 s`).

Để tránh hiện tượng mô hình học mẫu mới rồi quên kiến thức cũ, mỗi đợt học lại luôn trộn **70% mẫu khó mới** (kiểm duyệt viên vừa duyệt) với **30% mẫu lõi ban đầu**.

Trước khi đưa vào sử dụng, phiên bản mới bắt buộc phải vượt qua bước chấm tự động trên tập kiểm thử độc lập (`Macro-F1` và độ nhạy từng lớp vi phạm `≥ 0,85`). Chỉ khi đạt chuẩn hệ thống mới nạp nóng cả `.onnx` và `.pth`, đồng thời luôn giữ sẵn nút quay lui phiên bản cũ (`99,3 ms`).

---

## 3. Lệnh điều hành nhóm (Git và kiểm tra trước khi merge)

### 3.1. Quản lý nhánh Git và review Pull Request

```powershell
# 1. Cập nhật GitHub username thật trong .github/CODEOWNERS trước khi push

# 2. Tạo nhánh dev và 3 nhánh làm việc riêng
git checkout -b dev
git branch feat/hai-core-xai
git branch feat/tam-vision
git branch feat/nam-video

# 3. Review PR của Tâm hoặc Nam trước khi merge vào dev
git fetch origin
git diff dev...origin/feat/tam-vision --stat   # Kiểm tra không chạm nhầm file dùng chung
git checkout dev
git merge --no-ff origin/feat/tam-vision
```

### 3.2. Kiểm tra nhanh trước khi merge vào `dev` hoặc `main`

```powershell
# Bật hạ tầng Docker
.\scripts\dev.ps1 up
.\scripts\dev.ps1 status

# Kiểm thử Backend (Java 25 LTS)
cd backend; mvn test

# Kiểm thử AI Service (Python)
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Kiểm tra TypeScript và build Frontend (Node 22 LTS)
cd frontend; npx tsc --noEmit; npm run build
```
