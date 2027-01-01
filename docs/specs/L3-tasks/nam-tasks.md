---
id: L3-NAM
level: L3
owner: nam
status: approved
approved_by: hai
updated: 2026-12-17
superseded_by: null
---
# L3 Tasks — Nam (Video Intelligence AI & Luồng Kiểm duyệt Video)

> **Quy tắc:** Chỉ đánh dấu `[x]` sau khi đã chạy DoD tương ứng. Chỉ sửa file thuộc vùng **Nam** (`AGENTS.md`: `ai-service/video/`, `backend/.../media/video/`, `frontend/src/components/chat/video/`).

---

## F09 — Pipeline Video AI 2 Pha (`I-frame + Grid 4×4` → `Zoom-in 3–4 fps` + `Mini-batch`)
- [x] **N-01:** Cài đặt `ffmpeg_extractor.py` (validate `ffprobe <= 60s`, lưu 1 file video vào `/tmp/aegis_jobs/{job_id}/`, trích I-frame + bù mẫu `> 2s` & Zoom-in qua RAM pipe, dọn `/tmp` 3 lớp) & `motion_filter.py` (Grid Motion Diff `4×4`, luôn giữ khung đầu)
  - **File:** `ai-service/video/ffmpeg_extractor.py`, `ai-service/video/motion_filter.py`
  - **DoD:** `pytest` kiểm chứng lọc 5 khung tĩnh còn 1 khung, giữ khung chỉ chuyển động ở góc 1/16 ảnh, và `/tmp/aegis_jobs/` sạch sau khi chạy.
- [x] **N-02:** Cài đặt `temporal_agg.py` (Mini-batch 8 khung quét đủ Pha 1 + Zoom-in Pha 2 `[t-1.5s, t+1.5s]` ở `3–4 fps` + Sliding Window $W=3$ + `early_stopped` chỉ skip Pha 2 Zoom-in khi vi phạm cực đoan, gom đủ `violated_segments`)
  - **File:** `ai-service/video/temporal_agg.py`
  - **DoD:** `pytest tests/test_video_pipeline.py` pass cả trường hợp 1 khung nhiễu lẻ (bị loại sau Zoom-in), quét đủ nhiều đoạn vi phạm ở Pha 1 khi `early_stopped = True` (skip Pha 2), và video `< 3` khung.
- [ ] **N-03:** Cài đặt `video_plugin.py` (kế thừa `BaseModerationPlugin`, gọi `MockClassifier`/`OnnxClassifier` từ `vision/`, gọi `DynamicThreshold` & `GradCamEngine` từ `xai/`, lưu peak frame toàn cục và các segment frame/Grad-CAM riêng lên MinIO)
  - **File:** `ai-service/video/video_plugin.py`, `ai-service/tests/test_video_pipeline.py`
  - **DoD:** Đẩy 1 job `.mp4` test vào `moderation.video.queue` với `MockClassifier` → nhận `ModerationResult` hợp lệ có `videoAnalysis.violated_segments`.

## F10 — Luồng Upload, Queue Video Riêng & Chặn Stream Bảo vệ (Java)
- [ ] **N-04:** Cài đặt `VideoUploadController` & `VideoModerationService` (`MP4/WEBM <= 50MB`, validate `duration <= 60s` bằng `ffprobe`, check `trust_score >= 20`, upload MinIO `raw-media`, ghi `PENDING`, đẩy `moderation.video.queue` tách biệt khỏi ảnh)
  - **File:** `backend/src/main/java/com/aegischat/media/video/VideoUploadController.java`, `backend/src/main/java/com/aegischat/media/video/VideoModerationService.java`
  - **DoD:** `03-video-upload.http` upload `.mp4` trả `202 Accepted` và lưu `video_analysis` vào MongoDB sau khi worker xong.
- [x] **N-05:** Cài đặt `VideoStreamController` (`GET /api/v1/messages/media/{messageId}/stream` hỗ trợ Range `206` & chặn `403` với `MINOR` non-`SAFE` / mọi `BLOCKED`) + Unit Test JUnit 5
  - **File:** `backend/src/main/java/com/aegischat/media/video/VideoStreamController.java`, `backend/src/test/java/com/aegischat/media/video/VideoModerationServiceTest.java`, `backend/src/test/java/com/aegischat/media/video/VideoStreamControllerTest.java`
  - **DoD:** `mvn test -Dtest="*Video*"` pass 100%, xác nhận `kid_demo` nhận `403` khi gọi `/stream` video `BLURRED`.

## F11 — Giao diện Video Chat & Timeline Chấm đỏ Mốc giây (React)
- [ ] **N-06:** Cài đặt `VideoUploader.tsx` (kiểm tra `MP4/WEBM <= 50MB`, duration `<= 60s`, khóa khi `trustScore < 20`) & `VideoMessageBubble.tsx` (`MINOR` ẩn chặt không `<video>`; `ADULT` 3 mức)
  - **File:** `frontend/src/components/chat/video/VideoUploader.tsx`, `frontend/src/components/chat/video/VideoMessageBubble.tsx`
  - **DoD:** `npx tsc --noEmit && npm run build` pass; `kid_demo` không render thẻ `<video>` khi video chưa `SAFE`.
- [ ] **N-07:** Cài đặt `VideoTimelinePanel.tsx` vẽ các chấm đỏ `violated_segments` `[start_sec, end_sec]`, click nhảy tới `start_sec` của `<video>` và đồng bộ đổi Grad-CAM / Evidence Frame tương ứng của đoạn đó
  - **File:** `frontend/src/components/chat/video/VideoTimelinePanel.tsx`
  - **DoD:** Click chấm đỏ trên UI tua đúng tới `start_sec` và hiển thị đầy đủ chỉ số `dedup_saved_ratio` & `early_stopped`.
