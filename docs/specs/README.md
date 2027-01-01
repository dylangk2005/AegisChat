# Hệ thống Đặc tả 3 Cấp & Quản lý Vòng đời Spec (`docs/specs/`)

Để tránh hiểu sai yêu cầu và hạn chế sửa chồng chéo mã nguồn, nhóm quản lý mọi thay đổi của **AegisChat** qua ba cấp tài liệu từ tổng quan đến chi tiết (`L1 → L2 → L3`).

Mỗi tệp đặc tả đều có phần thông tin đầu trang (YAML Frontmatter) ghi rõ ai phụ trách và tài liệu đã được duyệt hay chưa.

---

## 1. Cấu trúc 3 Cấp độ
- **`L1-system/`** *(Chỉ Hải sửa)*: Kiến trúc tổng, dải cổng, Schema PostgreSQL 10 bảng + MongoDB, Hợp đồng API / RabbitMQ / STOMP.
- **`L2-features/<member>/`** (`hai/`, `tam/`, `nam/`): Đặc tả từng tính năng (`F01`–`F11`, các tính năng sau dùng `F12`, `F13`...).
- **`L3-tasks/`**: Checklist nguyên tử (`hai-tasks.md`, `tam-tasks.md`, `nam-tasks.md`) gắn cứng file sở hữu và cách kiểm chứng (DoD).

---

## 2. Quy chuẩn 3 Trạng thái Vòng đời (`status`)

Mỗi file Spec bắt đầu bằng 7 trường YAML Frontmatter:

```yaml
---
id: F12
level: L2
owner: tam
status: draft        # draft | approved | archived
approved_by: null    # hai (khi đã duyệt)
updated: 2026-12-15
superseded_by: null  # ID spec thay thế (nếu bị thay thế)
---
```

| Trạng thái | Khi nào ở trạng thái này? | Quyền thi công & Quy tắc AI Agent |
| :--- | :--- | :--- |
| **`draft`** *(Bản nháp)* | Spec mới tạo hoặc đang chỉnh sửa hợp đồng lớn với nhóm. | **CHƯA được code.** Chỉ đọc để góp ý hoặc sửa cho khớp L1. |
| **`approved`** *(Đã chốt)* | Trưởng nhóm (**Hải**) đã duyệt khớp với L1 và không đụng file vùng người khác (`approved_by: hai`). | **Được phép code.** AI Agent chỉ nhận việc từ Spec `approved`. |
| **`archived`** *(Đã lưu trữ)* | Tính năng đã code xong, pass test & merge vào `main` **hoặc** bị thay thế bởi Spec mới (`superseded_by: Fxx`). | **Chỉ tra cứu / làm báo cáo.** AI Agent bỏ qua, không thi công. |

### Luồng chuyển trạng thái chuẩn
```text
[Tạo mới từ _TEMPLATE_L2.md]
        │
        ▼
  status: draft  ──(Chỉnh sửa chưa chốt)──┐
        │                                 │
        └────────(Hải duyệt OK)───────────┘
                        │
                        ▼
                 status: approved  ──► Code + Test + Cập nhật [x] L3
                        │
        (Merge xong vào main / hoặc bị thay thế)
                        │
                        ▼
                 status: archived
```

---

## 3. Cách tạo Spec mới cho các Tính năng Sau này (`F12+`)
1. **Copy khuôn mẫu:** Sao chép [`_TEMPLATE_L2.md`](./_TEMPLATE_L2.md) vào đúng thư mục `L2-features/<hai|tam|nam>/F12-ten-tinh-nang.md`.
2. **Giữ mặc định `status: draft`:** Điền đủ 6 mục (*Mục tiêu, Luồng xử lý, Đầu vào/Đầu ra, Edge Cases, File được phép đụng, Tiêu chí kiểm chứng*). Nếu cần thêm bảng/API/queue mới, báo Hải cập nhật L1 trước.
3. **Chờ duyệt lên `approved`:** Hải kiểm tra không chồng chéo file, đổi `status: approved`, `approved_by: hai`, rồi thêm task tương ứng vào `L3-tasks/<member>-tasks.md`.
4. **Kiểm tra nhanh toàn dự án:** Chạy lệnh dưới đây để xem bảng tổng hợp trạng thái mọi Spec và phát hiện file thiếu frontmatter:
   ```powershell
   .\scripts\dev.ps1 spec-status
   ```
