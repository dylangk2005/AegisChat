---
id: F09
level: L2
owner: nam
status: approved
approved_by: hai
updated: 2026-12-17
superseded_by: null
---
# F09: Pipeline Video Intelligence 2 Pha (`I-frame + Grid 4×4` → `Zoom-in 3–4 fps` + `Mini-batch ONNX`)

- **Phụ trách:** Nam
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Xây dựng bộ xử lý Video (`VideoPlugin` kế thừa `BaseModerationPlugin`) trong `ai-service/video/` tối ưu tài nguyên CPU theo kiến trúc **2 pha (Coarse-to-Fine)**: Pha 1 lướt toàn bộ video (`<= 60s`) bằng `FFmpeg` (I-frame + bổ sung khi khoảng cách `> 2s`) → lọc cảnh tĩnh bằng **Grid Motion Diff `4×4`** → suy luận **mini-batch 8 khung** quét đủ toàn video (nếu gặp vi phạm cực đoan thì bật `early_stopped = True` để bỏ qua Pha 2); Pha 2 chỉ **Zoom-in `3–4 fps`** quanh vùng nghi ngờ khi chưa bị `early_stopped` để xác nhận chính xác `violated_segments` và sinh Evidence Frame + Grad-CAM riêng cho từng đoạn vi phạm.

## 2. Luồng xử lý & Quy tắc Dọn `/tmp`
1. **Bước 0 — Kiểm tra & Lưu tạm 1 lần (`/tmp/aegis_jobs/{job_id}/`):**
   - Dùng `ffprobe` xác nhận luồng video hợp lệ và `duration <= 60s` (nếu lỗi codec hoặc vượt trần → raise `InvalidMediaException`).
   - Lưu **duy nhất 1 file video gốc** vào `/tmp/aegis_jobs/{job_id}/`; mọi khung hình FFmpeg cắt ra đọc thẳng vào RAM qua `pipe` (không ghi file `.jpg` rác ra đĩa).
   - **Chống đầy đĩa 3 lớp:** `shutil.rmtree` trong khối `finally`; dọn sạch `/tmp/aegis_jobs/` lúc Worker khởi động; tự xóa thư mục tồn quá `10 phút`.
2. **Pha 1 — Quét thô toàn bộ video (`ffmpeg_extractor.py` + `motion_filter.py`):**
   - `FFmpeg` trích các **I-frame (Keyframe)** (`-skip_frame nokey`) kèm timestamp `pts_time` thật; nếu khoảng cách giữa 2 I-frame `> 2.0s` (cảnh quay 1 cú dài), bổ sung lấy mẫu trung gian.
   - Khử khung đứng yên bằng **Grid Motion Diff `4×4`** (thu nhỏ khung về `64×64` ảnh xám, chia 16 ô `4×4`: chỉ cần `>= 1` ô đổi vượt ngưỡng là giữ lại khung, không để mất chuyển động nhỏ ở góc như `dHash` thuần). Luôn giữ khung đầu tiên.
   - Gom **mini-batch 8 khung** chạy qua `VisionClassifier` (`predict_batch_probs` hoặc vòng lặp tương thích `MockClassifier`). **Quét đủ Pha 1 & Skip Pha 2 khi vi phạm cực đoan:** Luôn chấm hết các khung đã lọc ở Pha 1 để không bỏ sót các đoạn vi phạm phía sau trên Timeline; nếu gặp `>= 1` khung đạt $S_{\text{viol}} \ge 0.95$ hoặc `>= 2` khung liên tiếp đạt $S_{\text{viol}} \ge 0.90$ ($P_{\text{Safe}} < 0.08$), gắn cờ `early_stopped = True` để **bỏ qua Pha 2 Zoom-in `4fps`**.
3. **Pha 2 — Zoom-in soi kỹ vùng nghi ngờ & Gom `violated_segments` (`temporal_agg.py`):**
   - Chỉ kích hoạt khi `early_stopped == False` và Pha 1 có khung nghi ngờ đạt $S_{\text{viol}} \ge 0.30$ tại mốc `t`: tua FFmpeg tới đoạn `[max(0, t - 1.5s), t + 1.5s]` cắt `3–4 fps` để chạy xác nhận.
   - Trên chuỗi khung tổng hợp, tính điểm cửa sổ trượt ($W = 3$):
     $$S_{\text{window}}(i) = 0.6 \cdot \max_{j \in [i, i+W-1]} S_{\text{viol}}(f_j) + 0.4 \cdot \frac{1}{W} \sum_{j=i}^{i+W-1} S_{\text{viol}}(f_j)$$
   - Điểm tổng hợp toàn video:
     $$S_{\text{video}} = \max\left(\max_i S_{\text{window}}(i),\; 0.85 \cdot \max_j S_{\text{viol}}(f_j)\right)$$
   - Gom các đoạn xác nhận có $S_{\text{viol}} \ge \theta_{\text{blur}}(u)$ thành `violated_segments: [{ start_sec, end_sec, max_score, predicted_class, evidence_frame_key, gradcam_key }]`.
   - Chọn **peak frame** toàn cục (khung có $S_{\text{viol}}$ lớn nhất) lưu lên MinIO `video-evidence-frames` và `gradcam-heatmaps`; đồng thời với mỗi đoạn khác trong `violated_segments`, sinh thêm `evidence_frame_key` (`{messageId}_seg{idx}_t{sec}.webp`) và `gradcam_key` (`{messageId}_seg{idx}_t{sec}_cam.webp`) riêng theo `seg.peak_frame` (tái sử dụng key toàn cục nếu trùng mốc peak chính).
4. **Lộ trình mở rộng tương lai (Khi nâng trần lên `5–10 phút`):**
   - Tăng ngưỡng upload & stream `Range 206`; tách queue `moderation.video.short` vs `moderation.video.long` (`prefetch=1`); giới hạn Pha 1 tối đa ~100–120 khung rải đều toàn video và Pha 2 tối đa 3–5 vùng nghi ngờ nặng nhất.

## 3. Đầu vào / Đầu ra
- **Input:** `video_bytes`, `context` (`sender_trust_score`, `global_config`).
- **Output:** `ModerationResult` với `mediaType = "VIDEO"` và `videoAnalysis` đầy đủ (`total_extracted_frames`, `unique_frames_after_filter`, `dedup_saved_ratio`, `zoomed_regions_count`, `early_stopped`, `peak_timestamp_sec`, `violated_segments`).

## 4. Edge Cases
- Video ngắn `< 3` khung sau Zoom-in: Sliding Window tự co $W = \min(3, K)$ để không chia cho 0 hoặc rớt index.
- Video bị lỗi codec / `ffprobe` báo `duration > 60s` / `ffmpeg` trả mã lỗi khác `0` → raise `InvalidMediaException` để RabbitMQ retry/đẩy DLQ, dọn sạch `/tmp/aegis_jobs/{job_id}` trong `finally`.
- Video hoàn toàn tĩnh (100% khung sau khung 1 bị lọc) → luôn giữ lại ít nhất khung đầu tiên $f_1$ để suy luận.
- File `.webm` thiếu `duration` trong header → kiểm tra qua decode stream và vẫn áp trần tối đa số khung an toàn.

## 5. File được phép đụng
- `ai-service/video/` (`ffmpeg_extractor.py`, `motion_filter.py`, `temporal_agg.py`, `video_plugin.py`)
- `ai-service/tests/test_video_pipeline.py`
- *(Chỉ gọi `MockClassifier`/`OnnxClassifier` từ `vision/` và `DynamicThreshold`/`GradCamEngine` từ `xai/`; không sửa code trong `vision/`, `core/`, `xai/`, `schemas.py`).*

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- `pytest` (`test_video_pipeline.py`):
  - Test `motion_filter.py` (Grid Motion Diff `4×4`): 5 khung giống nhau bị lọc còn 1 khung; khung chỉ có chuyển động nhỏ ở 1 góc vẫn được giữ lại.
  - Test `ffmpeg_extractor.py`: trích I-frame + đọc frame qua RAM pipe, dọn sạch `/tmp/aegis_jobs/{job_id}` sau khi chạy hoặc khi lỗi.
  - Test `temporal_agg.py`: test Pha 2 Zoom-in loại bỏ 1 khung nhiễu lẻ không bị chặn oan; test Pha 1 quét đủ các đoạn vi phạm trong khi `early_stopped = True` chỉ bỏ qua Pha 2 Zoom-in; test video `< 3` khung chạy không lỗi.
- Chạy end-to-end với `MockClassifier` trên 1 file `.mp4` ngắn (`moderation.video.queue` → `moderation.result.queue`) ra `video_analysis` hợp lệ.
