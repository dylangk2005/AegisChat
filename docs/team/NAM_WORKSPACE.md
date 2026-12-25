# Sổ tay Cá nhân — Nam (Video Intelligence AI & Luồng Kiểm duyệt Video)

> **Vai trò:** Xây dựng pipeline xử lý Video **2 pha** tiết kiệm CPU (`I-frame + Grid 4×4` $\rightarrow$ `Zoom-in 3–4 fps` + `Mini-batch ONNX`), luồng upload/stream bảo vệ trên Spring Boot (`ffprobe <= 60s`, `moderation.video.queue`), và giao diện phát Video + thanh Timeline chấm đỏ mốc giây vi phạm trên React.

---

## 1. Bản đồ Công việc của Bạn
- **Specs L2 phụ trách:** `docs/specs/L2-features/nam/` (`F09` → `F11`)
- **Checklist thi công:** [nam-tasks.md](../specs/L3-tasks/nam-tasks.md) (`N-01` → `N-07`)
- **Thư mục được phép tạo & sửa code:**
  - `ai-service/video/` (`ffmpeg_extractor.py`, `motion_filter.py`, `temporal_agg.py`, `video_plugin.py`) & `ai-service/tests/test_video_pipeline.py`
  - `backend/src/main/java/com/aegischat/media/video/` (và test tại `src/test/java/com/aegischat/media/video/`)
  - `frontend/src/components/chat/video/` (`VideoUploader.tsx`, `VideoMessageBubble.tsx`, `VideoTimelinePanel.tsx`)

---

## 2. Không cần chờ Tâm: Cách dùng `MockClassifier` để code Video ngay
Bạn có thể hoàn thành 100% pipeline `F09`–`F11` ngay khi **Tâm** đang train model trên Colab:
1. Trong `.env`, đặt `AI_INFERENCE_MODE=mock`.
2. Gọi `get_vision_classifier()` từ `ai-service/vision/` — hệ thống sẽ tự trả về `MockClassifier` có sẵn hàm `predict_probs(frame)` trả đúng vector 4 lớp (`Safe`, `Blood_Gore`, `Weapon_Threat`, `Fighting_Assault`).
3. Khi Tâm train xong `model_v1.0.onnx` và bạn đổi `.env` sang `AI_INFERENCE_MODE=onnx`, code `video_plugin.py` của bạn tự động chạy bằng ONNX thật mà không phải sửa 1 dòng nào.

---

## 3. Giải thích Nhanh 4 Thuật toán Video bạn phụ trách

Một video 30 giây (30 fps) có **900 bức ảnh**; nếu quét hết sẽ treo máy. Pipeline của bạn giải quyết bằng **2 pha thông minh**:

### 3.1. Lưu tạm `/tmp` gọn nhẹ & `ffprobe <= 60s` (`ffmpeg_extractor.py`)
- Validate thời lượng thật `<= 60s` bằng `ffprobe`. Tải **1 file video gốc** vào `/tmp/aegis_jobs/{job_id}/`, còn các khung hình FFmpeg cắt ra đọc thẳng vào RAM qua `pipe` (không ghi ảnh rác ra đĩa); dọn `/tmp` 3 lớp (trong `finally`, lúc Worker khởi động, và TTL quá 10 phút).

### 3.2. Pha 1: Đọc `I-frame` + Lọc đứng yên bằng **Grid Motion Diff `4×4`** (`motion_filter.py`)
- `FFmpeg` chỉ giải mã các **I-frame** (nhanh hơn 10–20 lần; tự bổ sung nếu khoảng cách `> 2s`) kèm timestamp `pts_time` thật.
- Chia khung hình `64×64` thành **16 ô (`4×4`)**: nếu cả 16 ô đều giống khung trước → bỏ qua; chỉ cần **1 ô ở góc có chuyển động** (như giơ dao) → giữ lại đưa vào **mini-batch 8 khung** cho AI chấm.
- **Nhớ kỹ khi bảo vệ:** Lọc khung tĩnh chỉ dùng **nội bộ trong 1 video**, tuyệt đối không dùng perceptual hash cho Redis cache ảnh toàn cục (nơi bắt buộc dùng `SHA-256`).

### 3.3. Pha 2: Zoom-in `3–4 fps` & Temporal Sliding Window ($W=3$) (`temporal_agg.py`)
- Chỉ khi Pha 1 thấy khung khả nghi ($S_{\text{viol}} \ge 0.30$) tại mốc `t`, quay lại cắt dày `3–4 fps` quanh `[t - 1.5s, t + 1.5s]` rồi chạy cửa sổ trượt $W=3$:
  $$S_{\text{window}}(i) = 0.6 \cdot \max_{j \in [i, i+2]} S_{\text{viol}}(f_j) + 0.4 \cdot \frac{1}{3} \sum_{j=i}^{i+2} S_{\text{viol}}(f_j)$$
- Điểm tổng hợp toàn video: $S_{\text{video}} = \max(\max_i S_{\text{window}}(i),\; 0.85 \cdot \max_j S_{\text{viol}}(f_j))$.
- Nếu video sau lọc có ít hơn 3 khung ($K < 3$), cửa sổ tự co về $W = \min(3, K)$.

### 3.4. Quét đủ Pha 1, Skip Pha 2 khi cực đoan & Grad-CAM theo từng đoạn (`violated_segments`)
- Trong Pha 1 (`1fps`): luôn chấm hết toàn bộ các khung sau `motion_filter` để phát hiện đầy đủ mọi đoạn vi phạm xuyên suốt video (`<= 60s`). Nếu gặp vi phạm cực đoan (`>= 0.95` hoặc 2 khung liên tiếp `>= 0.90`), bật `early_stopped = True` để **bỏ qua Pha 2 Zoom-in `3–4 fps`** giúp tiết kiệm CPU mà không làm mất đoạn vi phạm phía sau.
- Lưu khung nặng nhất (*peak frame*) và khung peak của từng đoạn trong `violated_segments` lên MinIO `video-evidence-frames`, nhờ `GradCamEngine` sinh heatmap tương ứng lên `gradcam-heatmaps`, trả về `violated_segments` để `VideoTimelinePanel.tsx` vẽ các chấm đỏ và chuyển Grad-CAM đúng theo từng mốc khi Admin bấm. *(Mở rộng tương lai `5–10 phút` sẽ tách queue ngắn/dài và giới hạn ngân sách khung Pha 1/Pha 2.)*

---

## 4. Quy trình Chạy & Kiểm tra Hằng ngày (Python 3.14 / Java 25 LTS / Node 22 LTS)
1. **Lấy code & bật hạ tầng:**
   ```powershell
   git checkout feat/nam-video
   .\scripts\dev.ps1 up
   ```
2. **Chú ý cài FFmpeg trên máy:**
   ```powershell
   winget install Gyan.FFmpeg
   ffmpeg -version
   ```
3. **Chạy test vùng Nam trước khi mở PR vào `dev`:**
   ```powershell
   cd ai-service; .\.venv\Scripts\python.exe -m pytest tests/test_video_pipeline.py
   cd ..\backend; mvn test -Dtest="*Video*"
   cd ..\frontend; npx tsc --noEmit; npm run build
   ```
