## Mô tả ngắn
<!-- Tóm tắt thay đổi của PR này -->

## Feature / Task tham chiếu
- **Spec L2:** `F__ - ...`
- **Task L3:** `- [x] ...` (trong `docs/specs/L3-tasks/...`)

## Thành viên thực hiện
- [ ] Hải (Lead / Core / XAI / Retrain)
- [ ] Tâm (Vision AI / Image Flow)
- [ ] Nam (Video AI / Video Flow)

## Checklist tự kiểm trước khi tạo PR
- [ ] Spec L2 tham chiếu đang ở `status: approved` (nếu đã hoàn tất 100% task L3 và sắp chốt vào `main`, nhớ chuyển Spec sang `status: archived`).
- [ ] Chỉ sửa file trong vùng thư mục sở hữu của mình (đối chiếu `AGENTS.md`).
- [ ] Không sửa file nền dùng chung (`pom.xml`, `package.json`, `requirements.txt`, `docker-compose.yml`, `common/dto/`, `types/`, `schemas.py`) khi chưa được Hải duyệt.
- [ ] Không đính kèm file nặng/bí mật (`.onnx`, `.pth`, `.pt`, `.env`, ảnh/video trong `dataset/raw/`).
- [ ] Các commit đã được tách nhỏ, gọn theo từng mục đích (ưu tiên 50–500 dòng/commit, tối đa ~1.000 dòng code viết tay) và dễ review.
- [ ] Đã chạy kiểm chứng cục bộ tương ứng (`mvn test`, `pytest`, `npx tsc --noEmit` / `npm run build`).
- [ ] Đã cập nhật trạng thái `[x]` trong file checklist L3 (`docs/specs/L3-tasks/`).
