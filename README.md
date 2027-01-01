<div align="center">

# AegisChat

**Ứng dụng nhắn tin thời gian thực tích hợp kiểm duyệt ảnh & video bạo lực bằng AI giải thích được chạy trên CPU**

**Tiếng Việt** | [English](./README.en.md)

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

<img src="docs/assets/landing.png" alt="Trang chủ AegisChat" width="100%"/>

<br/>

[Vì sao có AegisChat](#vì-sao-có-aegischat) ·
[Giao diện](#giao-diện--minh-chứng-ai) ·
[Kiến trúc](#kiến-trúc--lưu-trữ-đa-mô-hình) ·
[Số liệu AI](#bộ-dữ-liệu-mô-hình-v100--thực-nghiệm) ·
[Khởi chạy](#khởi-chạy-nhanh) ·
[API](#tổng-quan-api-hàng-đợi--websocket) ·
[Lộ trình](#hạn-chế--lộ-trình-phát-triển)

</div>

---

## Mục lục

- [Vì sao có AegisChat?](#vì-sao-có-aegischat)
- [Giao diện & Minh chứng AI](#giao-diện--minh-chứng-ai)
- [Tính năng chính](#tính-năng-chính)
- [Kiến trúc & Lưu trữ đa mô hình](#kiến-trúc--lưu-trữ-đa-mô-hình)
- [Bộ dữ liệu, Mô hình v1.0.0 & Thực nghiệm](#bộ-dữ-liệu-mô-hình-v100--thực-nghiệm)
- [Công nghệ sử dụng](#công-nghệ-sử-dụng)
- [Khởi chạy nhanh](#khởi-chạy-nhanh)
- [Tham khảo biến môi trường](#tham-khảo-biến-môi-trường)
- [Tài khoản Demo](#tài-khoản-demo)
- [Tổng quan API, Hàng đợi & WebSocket](#tổng-quan-api-hàng-đợi--websocket)
- [Kiểm thử & Build](#kiểm-thử--build)
- [Bảo mật, Quyền riêng tư & Đạo đức](#bảo-mật-quyền-riêng-tư--đạo-đức)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Hạn chế & Lộ trình phát triển](#hạn-chế--lộ-trình-phát-triển)
- [Nhóm thực hiện, Ghi nhận & Tài liệu](#nhóm-thực-hiện-ghi-nhận--tài-liệu)
- [Giấy phép](#giấy-phép)

---

## Vì sao có AegisChat?

Kiểm duyệt ảnh và video bạo lực trong ứng dụng nhắn tin thời gian thực luôn gặp bài toán đánh đổi khó:

| Cách tiếp cận | Mức độ an toàn | Trải nghiệm người dùng | Độ trễ & Vận hành |
| :--- | :--- | :--- | :--- |
| **Chỉ chờ báo cáo thủ công** | Phản ứng chậm — nội dung xấu tồn tại lâu trước khi gỡ | Kém với người nhận (đặc biệt vị thành niên) | Tồn đọng hàng chờ duyệt tay |
| **Một ngưỡng lọc tĩnh cố định** | Quá gắt với ảnh đỏ/món ăn/game hoặc bỏ lọt người tái phạm | Chặn nhầm nhiều hoặc lọt vi phạm | Cứng nhắc, bỏ qua ngữ cảnh |
| **AegisChat (AI theo ngữ cảnh)** | Khóa cứng `MINOR` ở server + siết ngưỡng theo `trust_score` người gửi | Nhắn chữ tức thì; ảnh sạch vẫn hiển thị; người lớn khiếu nại/mở xem được | **`4,80 ms` ONNX CPU** (`13,44 ms` trọn vòng), tách bất đồng bộ |

AegisChat phân loại media thành 4 nhóm nhãn: **`Safe`**, **`Blood_Gore`**, **`Weapon_Threat`** và **`Fighting_Assault`**.

---

## Giao diện & Minh chứng AI

### Chat 3 cột & Kiểm duyệt ảnh theo ngữ cảnh
<p align="center">
  <img src="docs/assets/chat-3col.png" alt="Giao diện Chat 3 cột và hiển thị kiểm duyệt theo ngữ cảnh" width="100%"/>
</p>
<sub>Ảnh an toàn hiển thị trực tiếp, ảnh nghi ngờ máu me bị chặn kèm nút <b>Khiếu nại</b>, còn ảnh nghi ngờ vũ khí với tài khoản trưởng thành được làm mờ kèm nút <b>Xem ảnh</b>.</sub>

### Cổng quản trị — Đối sánh Ảnh gốc & Bản đồ nhiệt Grad-CAM
<p align="center">
  <img src="docs/assets/admin-gradcam.png" alt="Cổng quản trị duyệt nội dung với Grad-CAM" width="100%"/>
</p>
<sub>Kiểm duyệt viên nhận hoặc hủy nhận phiếu, soi vùng chú ý Grad-CAM thật (<code>features.16.0</code>) song song ảnh gốc cùng biểu đồ xác suất 4 lớp.</sub>

### Cổng quản trị — Tab Mô hình AI & Nạp mẫu <code>ADMIN_UPLOAD</code>
<p align="center">
  <img src="docs/assets/admin-ai-model.png" alt="Tab Mô hình AI và nạp mẫu học lại" width="100%"/>
</p>
<sub>Theo dõi <code>Macro-F1</code>, <code>FPR</code>, số mẫu chờ học và kéo thả ảnh mẫu thủ công gắn nhãn riêng trước khi chạy <code>Live Head-Retrain</code>.</sub>

<details>
<summary><b>Xem thêm minh chứng phân tích AI</b> (Bẫy màu đỏ, Biểu đồ tốc độ CPU &amp; Phân tích lỗi Grad-CAM)</summary>
<br/>

<p align="center">
  <img src="docs/assets/red-bias-test.jpg" alt="Kiểm chứng bẫy màu đỏ trên dưa hấu, mì Ý và bánh kem" width="100%"/><br/>
  <sub><b>Kiểm chứng thiên kiến màu đỏ</b> — Ba ảnh thực phẩm &amp; dao cắt bánh đều xếp vào <code>Safe</code> (&gt; 99,7%)</sub>
</p>

<p align="center">
  <img src="docs/assets/cpu-latency.png" alt="Đối chứng độ trễ CPU giữa PyTorch gốc và ONNX Runtime" width="100%"/><br/>
  <sub><b>Đối chứng tốc độ CPU</b> — ONNX Runtime nhanh hơn <b>5,93×</b> so với PyTorch gốc ở ảnh đơn</sub>
</p>

<p align="center">
  <img src="docs/assets/error-analysis.jpg" alt="Bốn ca dự đoán sai thực tế kèm bản đồ nhiệt Grad-CAM" width="95%"/><br/>
  <sub><b>Phân tích lỗi (Grad-CAM)</b> — Hai ca báo nhầm (súng game, khán đài cổ vũ) và hai ca bỏ lọt không gây rùng rợn (bóng đen vector, ảnh đêm mờ)</sub>
</p>

</details>

---

## Tính năng chính

### Nhắn tin thời gian thực & Xác thực
- Phòng chat `1-1` và nhóm đầy đủ thư mục (`INBOX`, `REQUEST`, `ARCHIVED`, `RESTRICTED`), biệt danh, màu chủ đề, đang gõ phím, trạng thái online, kho chia sẻ (Phương tiện / Tệp / Liên kết), thông báo trình duyệt và âm báo.
- Xác thực kép: email/mật khẩu kèm **OTP 6 số** (lưu băm trên Redis, hạn 10 phút) và **Google OAuth 2.0** (kiểm tra `idToken` phía máy chủ).
- **Cổng tuổi trung lập (`Neutral Age Gate`)** với luồng 3 bước nền trắng cho tài khoản Google mới, không nhắc tới mốc khóa 18 tuổi để hạn chế khai gian.
- Nhập ảnh đại diện Google an toàn qua danh sách tên miền tin cậy chống SSRF (`*.googleusercontent.com`), giới hạn `≤ 5 MB`, kiểm tra magic bytes và quét AI `SAFE` trước khi lưu vào MinIO.

### An toàn nhiều lớp & Ngưỡng thích ứng
- **Bảo vệ theo độ tuổi (`MINOR` / `ADULT`):** Tài khoản dưới 18 tuổi bị khóa cứng `personal_shield = LOCKED_STRICT`; máy chủ trả `mediaUrl = null` với mọi tệp chưa `SAFE`. Đủ 18 tuổi tự nâng lên `ADULT` (`ON`).
- **Điểm Uy Tín động (`0–100`):** Ngưỡng tự động siết chặt khi điểm người gửi giảm. Chỉ `Blood_Gore` hoặc uy tín thấp mới chặn cứng (`BLOCKED`); cảnh vũ khí/ẩu đả mức trung bình mặc định làm mờ cho tài khoản `ADULT`.
- **Leo thang & hoàn điểm:** Điểm `< 50` (`MONITORED`) bật tiền kiểm (`PREMOD_HOLD`); `< 20` (`MEDIA_RESTRICTED`) khóa tạm gửi ảnh/video. Khiếu nại báo nhầm được duyệt an toàn sẽ hoàn lại 100% điểm đã trừ.

### Hậu kiểm giải thích được (XAI) & Học chủ động
- **Chính sách tạo phiếu chọn lọc:** Chỉ tự sinh phiếu với `PREMOD_HOLD` và các phiếu do người dùng chủ động gửi (`FALSE_POSITIVE_APPEAL`, `FALSE_NEGATIVE_REPORT`), giữ hàng chờ gọn trong khi rào chắn `MINOR` vẫn hoạt động độc lập ở tầng server.
- **Cổng quản trị hợp nhất:** Khóa nhận/hủy nhận phiếu, đối sánh ảnh gốc ↔ **Grad-CAM (`features.16.0`)**, phóng to lightbox, biểu đồ xác suất 4 lớp, quản lý người dùng (10 dòng/trang) và nhật ký kiểm toán.
- **`Live Head-Retrain` & `Rollback`:** Nạp ảnh mẫu thủ công (**`ADMIN_UPLOAD`**), đóng băng backbone MobileNetV3-Large, trộn **70% mẫu mới / 30% lõi**, kiểm tra qua **Evaluation Gate** trước khi triển khai và nạp nóng/quay lui cặp `.onnx` + `.pth` trên MinIO.

### Đường ống Video hai pha
- Kiểm tra định dạng & thời lượng (`MP4`/`WEBM`, `≤ 50 MB`, `≤ 60 s` qua `ffprobe`).
- **Pha 1:** Tách khung khóa (`I-frame`, bù mẫu khi giãn quá 2 s), lọc tĩnh bằng **`Grid Motion Diff 4×4`** và suy luận ONNX theo lô.
- **Pha 2:** Soi kỹ vùng nghi ngờ ở `3–4 fps` với cửa sổ trượt (`W = 3`), hỗ trợ dừng sớm khi phát hiện vi phạm nặng, lưu khung bằng chứng `.webp` + Grad-CAM và chấm đỏ trên thanh timeline.

---

## Kiến trúc & Lưu trữ đa mô hình

<p align="center">
  <img src="docs/assets/architecture.png" alt="Kiến trúc đa dịch vụ bất đồng bộ AegisChat" width="100%"/>
</p>

Tin nhắn văn bản bỏ qua hoàn toàn AI để đạt độ trễ thấp nhất. Tệp media đi lên MinIO, ghi trạng thái `PENDING` vào MongoDB rồi đẩy tác vụ qua RabbitMQ (`moderation.image.queue` và `moderation.video.queue` tách riêng kèm giới hạn `prefetch` để video dài không làm nghẽn ảnh đơn).

| Thành phần | Vai trò chính | Cổng mặc định |
| :--- | :--- | :--- |
| **PostgreSQL 16** | Nguồn dữ liệu ACID gồm 10 bảng quan hệ (`users`, `friendships`, `chat_rooms`, `room_members`, `trust_score_logs`, `moderation_tickets`, `training_samples`, `model_versions`, `ai_global_configs`, `audit_logs`) | `15432` |
| **MongoDB 8** | Collection `chat_messages` thông lượng cao (`ai_metadata`, `video_analysis`, `explainability`, `human_review`, `sync_version` lũy đẳng) | `17017` |
| **Redis 7** | Cache kết quả suy luận thô theo `SHA-256` (không cache quyết định phụ thuộc uy tín), presence heartbeat & mã OTP băm | `16379` |
| **MinIO** | Lưu trữ 4 bucket: `raw-media`, `gradcam-heatmaps`, `video-evidence-frames`, `active-learning` | `19000` (API) / `19001` (UI) |
| **RabbitMQ** | Hàng đợi `moderation.*`, `db.sync.*` kèm dead-letter queue (`moderation.dlq`, `db.sync.dlq`) | `25672` (AMQP) / `25673` (UI) |
| **Spring Boot 4.2** | REST API, JWT & Google Auth, WebSocket STOMP, ngưỡng động, lọc `mediaUrl = null`, `@Transactional` hậu kiểm & đồng bộ | `8088` |
| **FastAPI AI Service** | Suy luận ONNX CPU, Grad-CAM (`features.16.0`), video 2 pha, kiểm duyệt avatar đồng bộ & `Live Head-Retrain` | `8090` |
| **React + Vite** | Giao diện chat 3 cột, onboarding Google 3 bước, timeline video & Cổng quản trị 4 tab | `5174` |

---

## Bộ dữ liệu, Mô hình `v1.0.0` & Thực nghiệm

### Tải trọng số & dữ liệu sạch

Trọng số mô hình và bộ dữ liệu không lưu trên Git. Tải tại:

> **[AegisChat — Dataset & Models (Google Drive)](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8)**

| Tệp trên Drive | Dung lượng | Vị trí đặt tại máy | Mô tả |
| :--- | :---: | :--- | :--- |
| `models/model_v1.0.onnx` | `16,82 MB` | `ai-service/models/model_v1.0.onnx` | Trọng số suy luận CPU (1 tệp duy nhất) |
| `models/model_v1.0.pth` | `17,07 MB` | `ai-service/models/model_v1.0.pth` | Checkpoint PyTorch cho Grad-CAM & `Live Head-Retrain` |
| `aegis_dataset.zip` | `492,46 MB` | *(giải nén ngoài repo khi huấn luyện)* | Bộ dữ liệu sạch 4 lớp (`4.710` ảnh) |

### Phân bố bộ dữ liệu (`4.710` ảnh sạch)

Tổng hợp từ RLVS, Roboflow `blood_violence`, các tập vết thương/vũ khí trên Kaggle và mẫu âm khó lớp `Safe` (250 ảnh bẫy đỏ/thực phẩm, 140 dụng cụ nhà bếp, 100 meme sạch, ảnh chụp màn hình và 35 súng game 3D). Kiểm định: **`0` tệp lỗi**, **`0` ảnh trùng SHA-256**, **`0` rò rỉ `source_group`**.

| Lớp nhãn | `train` (70%) | `val` (15%) | `golden_test` (15%) | Tổng |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | 840 | 180 | 180 | **1.200** |
| `Blood_Gore` | 812 | 174 | 174 | **1.160** |
| `Weapon_Threat` | 784 | 168 | 168 | **1.120** |
| `Fighting_Assault` | 863 | 184 | 183 | **1.230** |
| **Tổng cộng** | **3.299** | **706** | **705** | **4.710** |

*Sáu bước làm sạch dữ liệu chính:* loại 62 ảnh AI tạo (DALL-E) và bản nén trùng; cắt tự động viền đen/trắng dày; cắt trần 2 video CCTV chiếm 81% ảnh súng (tăng đa dạng súng trong `golden_test` từ `14,6% → 36,3%`); chuyển 35 súng game 3D sang `Safe`; lọc ảnh mờ/tối và khử 432 cặp trùng gần (`dHash ≤ 6`); khóa theo `source_group`.

### Đánh giá mô hình `v1.0.0` (`golden_test`, `705` ảnh)

<p align="center">
  <img src="docs/assets/golden-test-cm.png" alt="Ma trận nhầm lẫn trên 705 ảnh Golden Test" width="100%"/>
</p>

Huấn luyện trên Google Colab Pro (`NVIDIA L4 24 GB`, chuyển giao 2 giai đoạn, `Focal Loss`, `seed = 42`, đạt đỉnh ở **Epoch 09** với `val_F1 = 0,9517`, dừng sớm ở Epoch 14).

| Lớp nhãn / Chỉ số | Precision | Recall | F1-Score | Số mẫu |
| :--- | :---: | :---: | :---: | :---: |
| `Safe` | `0,9148` | `0,8944` | `0,9045` | 180 |
| `Blood_Gore` | `0,9598` | `0,9598` | `0,9598` | 174 |
| `Weapon_Threat` | `0,9306` | `0,9583` | `0,9443` | 168 |
| `Fighting_Assault` | `0,9560` | `0,9508` | `0,9534` | 183 |
| **Accuracy** | — | — | **`0,9404` (663/705)** | **705** |
| **Macro Average** | `0,9403` | `0,9408` | **`0,9405`** | **705** |
| **FPR (`Safe`)** | — | — | **`10,56%` (19/180)** | 180 |

### Tóm tắt đối chứng trên CPU cục bộ

| Thí nghiệm | Kết quả | Ghi chú |
| :--- | :--- | :--- |
| **PyTorch vs ONNX (`batch = 1`)** | `28,46 ms` → **`4,80 ms`** (`5,93×`) | `p95: 6,05 ms`, sai lệch `6,26e-7`, trọn vòng **`13,44 ms`** |
| **PyTorch vs ONNX (`batch = 8`)** | `127,11 ms` → **`71,62 ms`** (`1,77×`) | **`8,95 ms/khung`**, sai lệch `3,49e-6` |
| **Ngưỡng động (vũ khí trung bình `S_viol = 0,6554`)** | `BLURRED` (uy tín 100/60) → **`BLOCKED`** (uy tín 35) | Ảnh bẫy đỏ (`0,0019`) luôn `SAFE` ở mọi mức uy tín |
| **Video 2 pha (4 chuỗi kiểm soát từ `golden_test`)** | Cảnh tĩnh 30s: **`30 → 1` (`96,7%`)**; Vũ khí ngắn 20s: **`20 → 4` (`80,0%`)** | Cảnh 2 đoạn ẩu đả bắt đủ cả hai (`56,7%`); cảnh động giữ `25/25` *(chưa đo trên `.mp4` qua FFmpeg)* |
| **`Live Head-Retrain` (12 mẫu khó `val` + 5 lõi, CPU)** | **`14,03 s`**, cổng trả `REJECTED_KEEP_CURRENT` | FPR giảm `10,56% → 9,44%` nhưng Macro-F1 giảm `94,05% → 93,53%` nên cổng tự chặn; **`Rollback` mất `99,3 ms`** |

---

## Công nghệ sử dụng

| Tầng | Công nghệ chính |
| :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, TailwindCSS, STOMP/SockJS client, Lucide Icons, Google Identity Services |
| **Backend** | Java 25 LTS, Spring Boot 4.2.0, Spring Security (JWT + xác thực Google ID token), Spring Data JPA & MongoDB, Spring AMQP, WebSocket STOMP, MapStruct, Maven 3.9+ |
| **AI & Thị giác máy tính** | Python 3.11–3.14, FastAPI, Uvicorn, MobileNetV3-Large, PyTorch CPU, ONNX Runtime, OpenCV, Pillow, NumPy, Grad-CAM (`features.16.0`), FFmpeg/ffprobe |
| **Lưu trữ & Hàng đợi** | PostgreSQL 16, MongoDB 8, Redis 7, MinIO S3, RabbitMQ 3 (Management UI & DLX/DLQ) |
| **Huấn luyện & Kiểm thử** | Google Colab Pro (`NVIDIA L4 24 GB`), JUnit 5 + Mockito, Pytest, `tsc` |

---

## Khởi chạy nhanh

> Nếu bạn tải **bản `.zip` nộp bài** hoặc chạy thử lần đầu, xem hướng dẫn chi tiết từng bước tại **[HUONG_DAN_SU_DUNG.md](./HUONG_DAN_SU_DUNG.md)**.

### Yêu cầu cài đặt
- **Docker Desktop** (đang chạy ở trạng thái `Engine running`)
- **Java 25 LTS** + **Maven 3.9+**
- **Python 3.11–3.14**
- **Node.js 22 LTS**
- **FFmpeg / ffprobe** *(tùy chọn — cần khi kiểm tra thời lượng và tách khung video `.mp4` / `.webm`)*

### 1. Dựng hạ tầng Docker & tạo `.env`
```powershell
git clone https://github.com/dylangk2005/AegisChat.git
cd AegisChat
git checkout dev   # Nhánh tích hợp mới nhất

.\scripts\dev.ps1 up
.\scripts\dev.ps1 status
```
Lệnh tự sao chép `.env.example` → `.env`, chạy 5 dịch vụ nền, tạo 4 bucket MinIO kèm ảnh mẫu, khai báo hàng đợi RabbitMQ và nạp sẵn 8 tài khoản demo.

### 2. Bật chế độ AI thật (tùy chọn)
Tải `model_v1.0.onnx` và `model_v1.0.pth` từ [Google Drive](https://drive.google.com/drive/folders/1RuIFUsasXftS0sQPhqKPIKRSeQtgOct8) bỏ vào `ai-service/models/`, rồi mở `.env` sửa:
```env
AI_INFERENCE_MODE=onnx
```
*(Giữ nguyên `AI_INFERENCE_MODE=mock` nếu chỉ test giao diện và luồng chat không cần tải file model.)*

### 3. Chạy 3 dịch vụ ứng dụng (3 cửa sổ PowerShell)
```powershell
# Cửa sổ 1 — Backend API & STOMP (http://localhost:8088)
cd backend
mvn spring-boot:run

# Cửa sổ 2 — AI Service (http://localhost:8090)
cd ai-service
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\uvicorn.exe main:app --host 0.0.0.0 --port 8090

# Cửa sổ 3 — Frontend (http://localhost:5174)
cd frontend
npm install
npm run dev
```

### 4. Kiểm tra & tắt hệ thống
- Truy cập giao diện tại **http://localhost:5174** và kiểm tra AI tại **http://localhost:8090/health** (`"mode": "onnx"`, `"modelVersion": "v1.0.0"`).
- Tắt Docker nhưng giữ nguyên dữ liệu: `.\scripts\dev.ps1 down`.
- Xóa sạch và nạp lại dữ liệu demo từ đầu: `.\scripts\dev.ps1 reset`.

---

## Tham khảo biến môi trường

Các biến chính trong [`.env.example`](./.env.example) (không bao giờ commit file `.env` thật):

| Biến | Mặc định | Bắt buộc | Ý nghĩa |
| :--- | :--- | :---: | :--- |
| `POSTGRES_PORT` / `MONGO_PORT` / `REDIS_PORT` | `15432` / `17017` / `16379` | Có | Cổng riêng cho ba cơ sở dữ liệu |
| `MINIO_PORT` / `MINIO_CONSOLE_PORT` | `19000` / `19001` | Có | API và giao diện quản trị MinIO |
| `RABBITMQ_PORT` / `RABBITMQ_MGMT_PORT` | `25672` / `25673` | Có | AMQP và giao diện quản trị RabbitMQ |
| `BACKEND_PORT` / `AI_SERVICE_PORT` / `FRONTEND_PORT` | `8088` / `8090` / `5174` | Có | Cổng chạy ba tiến trình ứng dụng |
| `JWT_SECRET` | *(giá trị dev)* | Có | Khóa ký JWT (`>= 64` ký tự khi lên production) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5174` | Có | Thêm domain tunnel (vd `https://*.trycloudflare.com`) khi demo từ xa |
| `AI_INFERENCE_MODE` | `mock` | Có | Đổi thành `onnx` sau khi chép `model_v1.0.{onnx,pth}` vào `ai-service/models/` |
| `AI_INTERNAL_API_KEY` | *(giá trị dev)* | Có | Khóa xác thực nội bộ cho `/internal/v1/*` |
| `SMTP_USERNAME` / `SMTP_PASSWORD` / `SMTP_FROM` | *(trống)* | Tùy chọn | Gmail App Password 16 ký tự để gửi OTP email thật |
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | *(trống)* | Tùy chọn | Cùng một OAuth 2.0 Web Client ID; nhớ khai báo origin trên Google Cloud Console |

---

## Tài khoản Demo

Mật khẩu chung cho cả 8 tài khoản seed (`infra/postgres/02-seed.sql`): **`Aegis@2026`**

| Username | Vai trò | Nhóm tuổi | Lá chắn | Uy tín / Trạng thái | Gợi ý test |
| :--- | :--- | :---: | :---: | :---: | :--- |
| `superadmin` | `SUPER_ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Quản lý Admin, chỉnh ngưỡng, `ADMIN_UPLOAD`, Retrain/Rollback & nhật ký |
| `admin` | `ADMIN` | `ADULT` | `ON` | `100` / `GOOD` | Nhận phiếu, soi Grad-CAM & quản lý người dùng |
| `hai` | `USER` | `ADULT` | `ON` | `96` / `GOOD` | Chat thường, bật/tắt lá chắn & khiếu nại |
| `tam` | `USER` | `ADULT` | `ON` | `98` / `GOOD` | Chat nhóm / góc nhìn người nhận |
| `nam` | `USER` | `ADULT` | `ON` | `94` / `GOOD` | Chat nhóm / test gửi video |
| `kid_demo` | `USER` | `MINOR` | `LOCKED_STRICT` | `100` / `GOOD` | Kiểm chứng chặn cứng `mediaUrl = null` (`< 18` tuổi) |
| `linh_ngo` | `USER` | `ADULT` | `ON` | `90` / `GOOD` | Tài khoản thành viên phổ thông |
| `spam_demo` | `USER` | `ADULT` | `ON` | `42` / `MONITORED` | Kích hoạt tiền kiểm `PREMOD_HOLD` |

---

## Tổng quan API, Hàng đợi & WebSocket

Hợp đồng chi tiết xem tại [`docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md`](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md).

### Nhóm REST endpoint chính
- **Auth:** `/api/v1/auth/register`, `login`, `refresh`, `verify-email`, `forgot-password`, `reset-password`, `google/config`, `google`
- **Friends & Rooms:** `/api/v1/users/search`, `/api/v1/friends/**`, `/api/v1/rooms`, `/rooms/search`, `/rooms/{id}/reopen`, `/rooms/{id}/messages`, `/rooms/{id}/shared`
- **Media & Appeals:** `POST /api/v1/messages/media` (`202 Accepted`), `GET .../stream`, `POST /api/v1/messages/{msgId}/appeal`
- **Profile & Shield:** `GET/PATCH /api/v1/users/me`, `.../avatar`, `.../shield` (`403` với `MINOR`), `.../trust-history`
- **Admin & Super Admin:** `/api/v1/admin/tickets/**` (`claim`, `unclaim`, `resolve`), `/api/v1/admin/users/**`, `/api/v1/super-admin/ai/{config,models,samples,retrain,rollback}`, `/audit-logs`
- **Internal AI (`X-Internal-Api-Key`):** `GET /health`, `POST /internal/v1/moderate/image`, `/internal/v1/retrain`, `/internal/v1/reload`

### Hàng đợi RabbitMQ & Kênh STOMP
- **Queues:** `moderation.image.queue`, `moderation.video.queue`, `moderation.result.queue`, `db.sync.queue` kèm `moderation.dlq` và `db.sync.dlq`.
- **STOMP:** `/app/chat.sendText`, `/app/chat.typing`, `/topic/room.{roomId}`, `/user/queue/room-events` (lọc URL riêng từng người nhận), `/user/queue/moderation-alerts`, `/user/queue/friend-events`, `/topic/admin.tickets`.

---

## Kiểm thử & Build

```powershell
# Backend — 80/80 JUnit 5 + Mockito pass
cd backend; mvn test

# AI Service — 26/26 Pytest pass
cd ai-service; .\.venv\Scripts\python.exe -m pytest

# Frontend — kiểm tra TypeScript & build (2.130 modules, 0 lỗi)
cd frontend; npx tsc --noEmit; npm run build
```

---

## Bảo mật, Quyền riêng tư & Đạo đức

- **Xử lý AI nội bộ 100%:** Toàn bộ ảnh và video được phân tích ngay trên máy chủ nội bộ, không gửi ra API kiểm duyệt bên thứ ba.
- **Bảo vệ vị thành niên:** Tài khoản `MINOR` không được tắt `personal_shield` (`403`), không tự sửa ngày sinh và không bao giờ nhận đường dẫn tệp chưa `SAFE`. Đăng nhập Google mới đi qua **Cổng tuổi trung lập**.
- **Chống SSRF & kiểm soát tệp tải lên:** Nhập ảnh đại diện Google chỉ cho phép `https://*.googleusercontent.com`, giới hạn `≤ 5 MB`, kiểm tra magic bytes và bắt buộc quét AI `SAFE`.
- **Chống đầu độc dữ liệu:** Chỉ `ADMIN` / `SUPER_ADMIN` được duyệt hoặc nạp `training_samples`; mô hình mới phải vượt qua **Evaluation Gate** trước khi thay thế phiên bản đang chạy, có ghi `audit_logs` và quay lui nhanh.

---

## Cấu trúc thư mục

```text
aegischat/
├── backend/                  # Spring Boot 4.2 (Auth, Chat, STOMP, Trust, XAI, Polyglot Sync)
├── ai-service/               # FastAPI (ONNX/PyTorch, Grad-CAM, Video 2 pha, Live Retrain)
│   └── models/               # Đặt model_v1.0.onnx & model_v1.0.pth (bỏ qua trên Git)
├── frontend/                 # React + Vite + TypeScript + TailwindCSS
├── infra/                    # Script khởi tạo PostgreSQL, MongoDB, RabbitMQ, MinIO
├── scripts/dev.ps1           # Script quản lý Docker trên Windows (up/down/status/reset)
├── dataset/                  # manifest.csv & script làm sạch/kiểm định dữ liệu
├── docs/                     # Đặc tả L1–L3, Design System, sổ tay nhóm & ảnh README
├── docker-compose.yml        # 5 dịch vụ nền + minio-init
├── .env.example              # Mẫu biến môi trường (sao chép sang .env)
├── HUONG_DAN_SU_DUNG.md      # Hướng dẫn chạy thử & kịch bản chấm bài từ bản .zip
├── README.md                 # Tài liệu tiếng Việt (mặc định)
├── README.en.md              # Tài liệu tiếng Anh
└── LICENSE                   # Giấy phép MIT
```

---

## Hạn chế & Lộ trình phát triển

- **Hạn chế hiện tại:** Tỷ lệ báo nhầm lớp `Safe` đang ở **`10,56%`** (chủ yếu ở ảnh súng game 3D và đám đông cổ vũ); hiện mới phân tích hình ảnh, chưa xét ngữ cảnh văn bản hay âm thanh kèm theo; nhánh video cần đo kiểm thêm trên kho `.mp4` thực tế qua FFmpeg; đăng nhập Google qua tên miền tunnel tạm cần thêm origin trên Google Cloud Console.
- **Lộ trình tiếp theo:**
  - [ ] Thu thập thêm mẫu âm khó qua học chủ động để giảm `FPR` lớp `Safe` xuống dưới `5%`.
  - [ ] Đo kiểm thực địa bằng FFmpeg trên nhiều video `.mp4` quay thật.
  - [ ] Bổ sung `TextPlugin` (ngôn từ thù ghét tiếng Việt) và `AudioPlugin` (âm thanh bạo lực) theo `BaseModerationPlugin`.
  - [ ] Lượng tử hóa `INT8` trên ONNX Runtime (mục tiêu `< 5 MB`) để tăng tốc xử lý lô video `batch = 8`.
  - [ ] Bổ sung HTTPS, CI/CD và giám sát trôi dữ liệu (Concept Drift) bằng Prometheus/Grafana.

---

## Nhóm thực hiện, Ghi nhận & Tài liệu

**Học phần:** Phát triển các Hệ thống Thông minh · Lớp `D23CQCNPM02-N` · Học viện Công nghệ Bưu chính Viễn thông (PTIT TP.HCM)

| MSSV | Họ và tên | Phụ trách chính |
| :--- | :--- | :--- |
| `N23DCCN153` | **Phạm Đình Hải** | Trưởng nhóm · Backend Core, Google Auth, XAI, Live Retrain, Admin Portal & mô hình ảnh `v1.0.0` |
| `N23DCCN189` | **Nguyễn Lê Hoài Tâm** | Phân hệ Vision AI & luồng xử lý ảnh |
| `N23DCCN175` | **Đặng Nguyễn Hoàng Nam** | Phân hệ Video AI & timeline cảnh báo |

**Ghi nhận nguồn dữ liệu:** Xây dựng từ các tập dữ liệu mở phục vụ học thuật gồm RLVS, Roboflow `blood_violence`, các bộ ảnh vết thương/vũ khí/món ăn/dụng cụ nhà bếp trên Kaggle và các mẫu ảnh đời thường.

<details>
<summary><b>Tài liệu kỹ thuật nội bộ (Specs & Workspace)</b></summary>

- [Quy tắc kho mã & phân vùng sở hữu (`AGENTS.md`)](AGENTS.md)
- [Chỉ mục đặc tả L1 / L2 / L3 (`docs/specs/README.md`)](docs/specs/README.md)
- [Thiết kế CSDL đa mô hình (`L1-02`)](docs/specs/L1-system/02-database-polyglot.md)
- [Hợp đồng REST API, RabbitMQ & STOMP (`L1-03`)](docs/specs/L1-system/03-api-rabbitmq-stomp-contract.md)
- [Design System (`docs/design-system/DESIGN_SYSTEM.md`)](docs/design-system/DESIGN_SYSTEM.md)
- Sổ tay thành viên: [Hải](docs/team/HAI_WORKSPACE.md) · [Tâm](docs/team/TAM_WORKSPACE.md) · [Nam](docs/team/NAM_WORKSPACE.md)

</details>

---

## Giấy phép

Phát hành theo **[Giấy phép MIT](./LICENSE)**. Các tập dữ liệu gốc giữ nguyên giấy phép từ nguồn cung cấp và chỉ được tham chiếu cho mục đích học tập, nghiên cứu.
