# Sổ tay Cá nhân: Nam (AI Video và Luồng Kiểm duyệt Video)

**Phạm vi phụ trách:** Xây dựng quy trình kiểm duyệt video **hai bước** tiết kiệm CPU (`I-frame + lưới 4×4` → `soi kỹ 3–4 fps` theo lô ONNX), luồng tải lên và phát video bảo vệ ở Backend (`ffprobe ≤ 60s`, hàng đợi `moderation.video.queue`), cùng giao diện phát video có đánh dấu các mốc vi phạm trên thanh thời gian ở Frontend.

---

## 1. Bản đồ công việc

- **Tài liệu đặc tả L2:** `docs/specs/L2-features/nam/` (`F09` → `F11`)
- **Danh sách đầu việc L3:** [nam-tasks.md](../specs/L3-tasks/nam-tasks.md) (`N-01` → `N-07`)
- **Thư mục được phép tạo và sửa code:**
  - `ai-service/video/` (`ffmpeg_extractor.py`, `motion_filter.py`, `temporal_agg.py`, `video_plugin.py`) và `ai-service/tests/test_video_pipeline.py`
  - `backend/src/main/java/com/aegischat/media/video/` (và test tương ứng tại `src/test/java/com/aegischat/media/video/`)
  - `frontend/src/components/chat/video/` (`VideoUploader.tsx`, `VideoMessageBubble.tsx`, `VideoTimelinePanel.tsx`)

---

## 2. Chạy và lập trình song song bằng `MockClassifier`

Bạn có thể xây dựng và kiểm thử hoàn chỉnh luồng `F09`–`F11` mà không cần chờ mô hình thật từ Tâm:

1. Trong tệp `.env`, giữ chế độ `AI_INFERENCE_MODE=mock`.
2. Gọi `get_vision_classifier()` từ `ai-service/vision/`. Hệ thống tự trả về bộ phân loại giả lập với cùng hàm `predict_probs(frame)` trả đủ bốn nhãn (`Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`).
3. Khi đã có `model_v1.0.onnx` và đổi `.env` sang `AI_INFERENCE_MODE=onnx`, mã nguồn trong `video_plugin.py` tự động chạy bằng mô hình thật mà không cần sửa lại.

---

## 3. Giải thích dễ hiểu 4 bước xử lý video

Một đoạn video dài 30 giây (30 khung/giây) có tới **900 bức ảnh**. Nếu đưa toàn bộ đi phân loại, CPU máy cá nhân sẽ rất dễ bị quá tải. Quy trình hai bước giúp giải quyết gọn bài toán này:

### 3.1. Kiểm tra thời lượng và xử lý tạm gọn nhẹ (`ffmpeg_extractor.py`)

Hệ thống dùng `ffprobe` xác nhận thời lượng thật của video không vượt quá `60 giây`. Mỗi lần xử lý chỉ lưu tạm **1 tệp video gốc** trong `/tmp/aegis_jobs/{job_id}/`.

Các khung hình do `FFmpeg` cắt ra được đọc thẳng vào RAM qua `pipe` để tránh sinh rác trên ổ cứng. Thư mục tạm được dọn tự động ở ba nơi: trong khối `finally`, khi Worker khởi động và khi tệp tồn tại quá 10 phút.

### 3.2. Bước 1: Lấy khung khóa và lọc cảnh đứng yên (`motion_filter.py`)

`FFmpeg` chỉ tách các **khung khóa (I-frame)** nên nhanh hơn nhiều lần so với giải mã toàn bộ (tự bù thêm mẫu nếu khoảng cách giữa hai khung khóa lớn hơn `2 giây`).

Mỗi khung hình được thu nhỏ về `64×64` và chia thành **16 ô (`4×4`)**. Nếu cả 16 ô đều gần như đứng yên so với khung trước thì bỏ qua. Chỉ cần một ô ở góc có thay đổi đáng kể (ví dụ có người giơ vật nguy hiểm) là khung đó được giữ lại để chạy ONNX theo lô 8 khung.

Lưu ý khi thuyết trình: cách lọc khung tĩnh này chỉ dùng **bên trong một video**. Bộ đệm Redis toàn cục vẫn bắt buộc dùng mã băm `SHA-256`.

### 3.3. Bước 2: Soi kỹ đoạn nghi ngờ với cửa sổ trượt (`temporal_agg.py`)

Chỉ khi Bước 1 phát hiện khung có điểm rủi ro `S_viol ≥ 0,30` tại mốc thời gian `t`, hệ thống mới quay lại cắt dày `3–4 fps` quanh khoảng `[t - 1,5s, t + 1,5s]`.

Trên chuỗi điểm đó, hệ thống tính điểm từng cửa sổ trượt 3 khung (`W = 3`) theo công thức dễ hiểu:

- `S_window(i) = 0,6 × max(S_viol trong 3 khung) + 0,4 × trung_binh(S_viol trong 3 khung)`
- Điểm cuối cùng của toàn video: `S_video = max(max(S_window), 0,85 × max(S_viol))`

Nếu sau khi lọc cảnh tĩnh mà video còn ít hơn 3 khung (`K < 3`), độ rộng cửa sổ tự động co lại bằng `K`.

### 3.4. Lưu khung bằng chứng và đánh dấu trên thanh thời gian

Ở Bước 1, hệ thống luôn rà hết toàn bộ các khung sau lọc để không bỏ sót đoạn vi phạm phía sau. Khi gặp vi phạm rất rõ (`≥ 0,95` hoặc hai khung liên tiếp `≥ 0,90`), hệ thống bật `early_stopped = True` để bỏ qua Bước 2 soi dày, vừa tiết kiệm CPU vừa giữ đủ danh sách các đoạn vi phạm.

Khung hình nặng nhất của từng đoạn được lưu lên MinIO `video-evidence-frames`, kèm bản đồ nhiệt Grad-CAM trong `gradcam-heatmaps`. Danh sách `violated_segments` gửi về giao diện giúp `VideoTimelinePanel.tsx` vẽ các chấm đỏ và chuyển đúng ảnh Grad-CAM khi quản trị viên bấm vào từng mốc.

---

## 4. Quy trình làm việc và kiểm thử

1. **Lấy code mới và bật hạ tầng Docker:**
   ```powershell
   git checkout feat/nam-video
   .\scripts\dev.ps1 up
   ```
2. **Cài FFmpeg trên máy Windows (nếu chưa có):**
   ```powershell
   winget install Gyan.FFmpeg
   ffmpeg -version
   ```
3. **Chạy kiểm thử phần phụ trách trước khi mở PR vào `dev`:**
   ```powershell
   cd ai-service; .\.venv\Scripts\python.exe -m pytest tests/test_video_pipeline.py
   cd ..\backend; mvn test -Dtest="*Video*"
   cd ..\frontend; npx tsc --noEmit; npm run build
   ```
