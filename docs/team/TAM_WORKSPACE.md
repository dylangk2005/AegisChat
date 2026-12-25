# Sổ tay Cá nhân — Tâm (Vision AI & Luồng Kiểm duyệt Ảnh)

> **Vai trò:** Chuẩn bị bộ dữ liệu Ảnh 4 lớp (`90/10`), huấn luyện **MobileNetV3-Large** trên Google Colab xuất **ONNX**, xây luồng upload/cache `SHA-256`/khiếu nại trên Spring Boot và giao diện hiển thị Ảnh `MINOR` vs `ADULT` trên React.

---

## 1. Bản đồ Công việc của Bạn
- **Specs L2 phụ trách:** `docs/specs/L2-features/tam/` (`F06` → `F08`)
- **Checklist thi công:** [tam-tasks.md](../specs/L3-tasks/tam-tasks.md) (`T-01` → `T-07`)
- **Thư mục được phép tạo & sửa code:**
  - `dataset/` (`README.md`, `scripts/prepare_dataset.py`, `manifest.csv` — ảnh raw/processed lưu trên Google Drive, không commit lên Git)
  - `ai-service/vision/` (`preprocess.py`, `mock_classifier.py`, `onnx_classifier.py`, `image_plugin.py`, `train_colab.ipynb`)
  - `backend/src/main/java/com/aegischat/media/image/` (và test tại `src/test/java/com/aegischat/media/image/`)
  - `frontend/src/components/chat/image/` (`ImageUploader.tsx`, `ImageMessageBubble.tsx`, `AppealModal.tsx`)

> ⚠️ **Lưu ý quan trọng cho Nam:** Không đổi tên hàm / chữ ký `predict_probs` trong `mock_classifier.py` và `onnx_classifier.py` để pipeline Video của Nam chạy song song không bị lỗi.

---

## 2. Giải thích Nhanh Lý thuyết AI cho Phần của Bạn

### 2.1. CNN 3 tầng đọc ảnh như thế nào?
Máy tính không nhìn thấy "con dao" mà chỉ thấy ma trận số màu `0..255`. Mạng **CNN** xử lý qua 3 cấp:
1. **Tầng nông:** Tìm nét thẳng, góc nhọn, mảng đỏ tươi, ánh kim.
2. **Tầng giữa:** Ghép nét → *"góc nhọn + ánh kim = lưỡi dao"*, *"đỏ tươi loang = vết máu"*.
3. **Tầng sâu:** Kết luận xác suất 4 lớp: `Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`.

### 2.2. Tại sao chọn MobileNetV3-Large + Transfer Learning?
- **Transfer Learning:** Thay vì dạy từ số 0 (dễ học vẹt khi ít ảnh), ta lấy mạng đã học **1,4 triệu ảnh ImageNet** rồi chỉ dạy thêm chuyên môn 4 lớp bạo lực.
- **MobileNetV3-Large:** Nặng chỉ ~20 MB, có *Depthwise Separable Conv* + *SE-Block*, chạy trên CPU laptop chỉ mất **30–60 ms/ảnh** (`< 100ms`), vừa nhanh cho chat realtime vừa quét được nhiều khung video của Nam.

### 2.3. Chiến lược Dataset: Nguồn mở + Ảnh Game/Anime/Meme + 10–15% Ảnh Bẫy trong `Safe`
- **Nguồn mở:** `RLVS` + `RWF-2000` (`Fighting_Assault`), `Sohas Weapon` (`Weapon_Threat`), ảnh vết thương công khai (`Blood_Gore`), `COCO/ImageNet` + **ảnh chụp game, anime, meme, screenshot** (`Safe`).
- **10–15% ảnh bẫy (*Hard Negatives*) trong lớp `Safe`:** Sốt cà chua, tương ớt, dưa hấu, dao cắt bánh kem, súng nước, ảnh ôm nhau thể thao — giúp AI không *"thấy màu đỏ là đoán máu"*.
- **Chia cố định `70% Train / 15% Validation / 15% Golden Test` theo `source_group` / `video_id`** bằng `dataset/scripts/prepare_dataset.py` (khử trùng `SHA-256` và giữ các khung của cùng 1 video ở cùng 1 tập để chống lộ đề tuyệt đối).
- **`preprocess.py`:** Tự xoay ảnh chụp dọc theo **EXIF** và resize **letterbox** `224×224` (hỗ trợ cả mini-batch `[B, 3, 224, 224]`).

### 2.4. Phân biệt Google Colab vs PyTorch vs ONNX
| Công cụ | Dùng để làm gì? |
| :--- | :--- |
| **Google Colab** | Mượn GPU miễn phí train bản gốc `v1.0` trong ~10 phút (`train_colab.ipynb`). |
| **PyTorch** | Trên Colab dùng để train; ở máy local chỉ dùng cho Grad-CAM & Live Retrain của Hải. |
| **ONNX Runtime** | Định dạng tối ưu để suy luận ảnh thực tế hằng ngày nhanh gấp 2–3 lần PyTorch gốc. |

### 2.5. Vì sao Redis Cache dùng `SHA-256` mà CẤM dùng `pHash`/`dHash` cho Ảnh?
- Nếu dùng `pHash` (so giống gần đúng) cho ảnh sạch, kẻ xấu có thể lấy 1 ảnh phong cảnh sạch đã duyệt rồi **dán thêm 1 con dao nhỏ vào góc ảnh**; `pHash` vẫn tưởng giống 98% và cho lọt qua!
- Dùng **`SHA-256`** khớp từng bit: đổi 1 pixel là hash đổi hoàn toàn → bắt buộc chạy lại AI.

---

## 3. Quy trình Chạy & Kiểm tra Hằng ngày (Python 3.14 / Java 25 LTS / Node 22 LTS)
1. **Lấy code & bật hạ tầng:**
   ```powershell
   git checkout feat/tam-vision
   .\scripts\dev.ps1 up
   ```
2. **Train Colab & đồng bộ file model:**
   - Upload `dataset` (đã chạy `prepare_dataset.py`) lên Google Drive cá nhân/nhóm, chạy `ai-service/vision/train_colab.ipynb` (Warm-up 5 epoch `lr=1e-3` → Fine-tune 15–20 epoch `lr=1e-4` + Focal Loss).
   - Tải `model_v1.0.onnx` và `model_v1.0.pth` đưa vào Google Drive chung của nhóm, copy vào `ai-service/models/` (Git sẽ tự ignore).
3. **Chạy test vùng Tâm trước khi mở PR vào `dev`:**
   ```powershell
   cd ai-service; .\.venv\Scripts\python.exe -m pytest tests/test_vision_classifier.py
   cd ..\backend; mvn test -Dtest="*Image*,*Appeal*"
   cd ..\frontend; npx tsc --noEmit; npm run build
   ```
