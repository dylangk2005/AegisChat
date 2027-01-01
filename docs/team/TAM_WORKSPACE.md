# Sổ tay Cá nhân: Tâm (Vision AI và Luồng Kiểm duyệt Ảnh)

**Phạm vi phụ trách:** Chuẩn bị bộ dữ liệu ảnh bốn lớp (`4.710` ảnh sạch, chia `70/15/15`), huấn luyện mô hình **MobileNetV3-Large** trên Google Colab rồi xuất sang **ONNX**, xây dựng luồng tải ảnh, lưu đệm theo `SHA-256`, khiếu nại ở Backend và giao diện hiển thị ảnh ở Frontend.

---

## 1. Bản đồ công việc

- **Tài liệu đặc tả L2:** `docs/specs/L2-features/tam/` (`F06` → `F08`)
- **Danh sách đầu việc L3:** [tam-tasks.md](../specs/L3-tasks/tam-tasks.md) (`T-01` → `T-07`)
- **Thư mục được phép tạo và sửa code:**
  - `dataset/` (`README.md`, `scripts/prepare_dataset.py`, `manifest.csv`; ảnh gốc và ảnh đã xử lý lưu trên Google Drive, không đẩy lên Git)
  - `ai-service/vision/` (`preprocess.py`, `mock_classifier.py`, `onnx_classifier.py`, `image_plugin.py`, `train_colab.ipynb`)
  - `backend/src/main/java/com/aegischat/media/image/` (và test tương ứng tại `src/test/java/com/aegischat/media/image/`)
  - `frontend/src/components/chat/image/` (`ImageUploader.tsx`, `ImageMessageBubble.tsx`, `AppealModal.tsx`)

> **Lưu ý phối hợp với Nam:** Giữ nguyên tên hàm và chữ ký `predict_probs` trong `mock_classifier.py` và `onnx_classifier.py` để luồng video của Nam dùng chung không bị lỗi.

---

## 2. Giải thích dễ hiểu các kiến thức AI chính

### 2.1. Mạng CNN đọc ảnh qua 3 cấp như thế nào?

Máy tính chỉ nhìn thấy ảnh dưới dạng lưới các con số màu từ `0` đến `255`. Mạng **CNN** học dần từ chi tiết nhỏ đến nội dung tổng thể qua ba tầng:

1. **Tầng nông:** Nhận diện nét thẳng, góc nhọn, mảng màu đỏ tươi hoặc ánh kim loại.
2. **Tầng giữa:** Kết hợp các nét đơn để nhận ra hình dáng quen thuộc như lưỡi dao hoặc vết máu loang.
3. **Tầng sâu:** Đưa ra tỷ lệ dự đoán cho bốn nhóm `Safe`, `Blood_Gore`, `Weapon_Threat` và `Fighting_Assault`.

### 2.2. Vì sao chọn MobileNetV3-Large và học chuyển giao?

Thay vì dạy mô hình từ con số 0 rất dễ bị học vẹt khi dữ liệu chưa lớn, nhóm dùng **học chuyển giao (Transfer Learning)** từ mạng đã học sẵn trên tập ImageNet rồi tinh chỉnh riêng cho bốn nhóm bạo lực.

**MobileNetV3-Large** gọn nhẹ (khoảng `16–20 MB`), cân bằng tốt giữa độ chính xác và tốc độ. Sau khi chuyển sang **ONNX Runtime**, thời gian phân loại thực tế trên CPU cá nhân chỉ còn **`4,80 ms`/ảnh đơn** (trọn vòng dịch vụ `13,44 ms`), đủ nhanh cho ứng dụng nhắn tin lẫn quét khung hình video.

### 2.3. Chiến lược xây dựng bộ dữ liệu `4.710` ảnh sạch

Dữ liệu kết hợp các nguồn mở (`RLVS`, Roboflow `blood_violence`, các bộ ảnh vết thương/vũ khí trên Kaggle) cùng nhóm **ảnh đời thường dễ gây nhầm** trong lớp `Safe` như sốt cà chua, dưa hấu, bánh kem có dao cắt, dụng cụ bếp, meme sạch và súng trong trò chơi.

Toàn bộ ảnh được khử trùng, loại ảnh lỗi và chia cố định **`70%` huấn luyện (`3.299`) / `15%` xác thực (`706`) / `15%` kiểm thử độc lập (`705`)** theo từng nhóm nguồn (`source_group`). Cách chia này giúp các khung hình từ cùng một video không bị lọt sang cả hai tập, tránh ảo giác độ chính xác.

Trong tệp `preprocess.py`, ảnh được tự động xoay đúng chiều EXIF và đưa về kích thước `224×224` theo kiểu giữ tỷ lệ khung hình (letterbox), hỗ trợ xử lý cả ảnh đơn lẫn theo lô.

### 2.4. Phân biệt Google Colab, PyTorch và ONNX Runtime

| Công cụ | Vai trò trong dự án |
| :--- | :--- |
| **Google Colab** | Mượn GPU để huấn luyện phiên bản mô hình gốc `v1.0.0` (`train_colab.ipynb`). |
| **PyTorch** | Dùng khi huấn luyện trên Colab và khi chạy Grad-CAM hoặc học lại nhanh trên máy cá nhân. |
| **ONNX Runtime** | Định dạng tối ưu để phân loại ảnh hằng ngày nhanh hơn **`5,93×`** so với PyTorch gốc trên CPU. |

### 2.5. Vì sao bộ đệm Redis dùng `SHA-256` thay vì `pHash` hay `dHash`?

Nếu lưu đệm ảnh sạch theo độ giống gần đúng (`pHash`/`dHash`), kẻ xấu có thể lấy một ảnh phong cảnh an toàn đã được duyệt rồi ghép thêm con dao nhỏ vào góc ảnh. Hệ thống vẫn tưởng giống cũ và cho lọt qua.

Dùng mã băm **`SHA-256`** sẽ kiểm tra khớp từng bit. Chỉ cần thay đổi một điểm ảnh là mã băm đã khác hoàn toàn, buộc AI phải phân tích lại từ đầu.

---

## 3. Quy trình làm việc và kiểm thử

1. **Lấy code mới và bật hạ tầng Docker:**
   ```powershell
   git checkout feat/tam-vision
   .\scripts\dev.ps1 up
   ```
2. **Huấn luyện trên Colab và đồng bộ trọng số:**
   - Tải bộ dữ liệu đã làm sạch lên Google Drive và chạy `ai-service/vision/train_colab.ipynb`.
   - Tải về cặp `model_v1.0.onnx` và `model_v1.0.pth`, lưu lên Google Drive chung rồi chép vào `ai-service/models/` (Git tự động bỏ qua).
3. **Chạy kiểm thử phần phụ trách trước khi mở PR vào `dev`:**
   ```powershell
   cd ai-service; .\.venv\Scripts\python.exe -m pytest tests/test_vision_classifier.py
   cd ..\backend; mvn test -Dtest="*Image*,*Appeal*"
   cd ..\frontend; npx tsc --noEmit; npm run build
   ```
