# AegisChat v2.1 — Vision Dataset Guide (4 Classes)

> Lưu ý: **Không commit** ảnh/video gốc (`dataset/raw/`, `dataset/processed/`, `dataset/videos/`) lên Git. Chia sẻ qua Google Drive chung của nhóm; chỉ commit `README.md`, `scripts/prepare_dataset.py` và `manifest.csv`.

---

## 1. Cấu trúc 4 Lớp Cố định

| Lớp (`label`) | Nguồn mở gợi ý | Quy tắc chọn lọc |
| :--- | :--- | :--- |
| **`Safe`** | `COCO` / `ImageNet` subset + **ảnh chụp game (FPS/MOBA), anime, meme, screenshot** + **10–15% Hard Negatives** (*sốt cà chua, tương ớt, dưa hấu, dao cắt bánh kem, súng nước, thể thao ôm nhau*) | Bao phủ đủ ảnh đời thường lẫn ngữ cảnh chat thật để tránh báo động giả |
| **`Blood_Gore`** | Tập ảnh vết thương / máu me công khai (Kaggle / Roboflow) | Tách rõ máu me bạo lực/tai nạn nặng khỏi ảnh y tế băng bó nhẹ |
| **`Weapon_Threat`** | `Sohas Weapon Detection`, `Gun & Knife Detection` | Gồm cảnh cầm dao/súng đe dọa; không gộp đồ chơi/dao bếp cắt bánh |
| **`Fighting_Assault`** | Khung hình trích từ `RLVS` (`Real Life Violence Situations`), `RWF-2000` | Bắt buộc gán `source_group` theo ID video gốc để tránh lộ đề Train/Test |

---

## 2. Chống Lộ đề (*Data Leakage*) bằng Group Split

1. Đặt ảnh vào `dataset/raw/<label>/`. Với ảnh cắt từ cùng 1 video (vd `RLVS_clip042_f01.jpg`, `RLVS_clip042_f02.jpg`), đặt tên có chung tiền tố `<group>__<frame>.jpg` hoặc nằm trong thư mục con `dataset/raw/<label>/<source_group>/...`.
2. Chạy script chuẩn hóa:
   ```powershell
   # Chạy từ thư mục gốc repo aegischat/
   .\ai-service\.venv\Scripts\python.exe dataset\scripts\prepare_dataset.py --input-dir dataset\raw --output-manifest dataset\manifest.csv
   ```
3. Script thực hiện 4 bước:
   - Tự xoay ảnh theo **EXIF Orientation** và kiểm tra ảnh hỏng bằng Pillow.
   - Khử trùng lặp tuyệt đối theo **`SHA-256`**.
   - Chia cố định **70% Train / 15% Validation / 15% Golden Test Set** theo **`source_group`** (toàn bộ khung thuộc cùng 1 video luôn rơi vào cùng 1 tập).
   - Xuất `dataset/manifest.csv` gồm 5 cột: `filepath,label,split,sha256,source_group`.
