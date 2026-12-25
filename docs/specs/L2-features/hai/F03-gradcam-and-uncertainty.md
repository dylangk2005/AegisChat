---
id: F03
level: L2
owner: hai
status: approved
approved_by: hai
updated: 2026-12-17
superseded_by: null
---
# F03: XAI Grad-CAM, Ngưỡng Động (`Dynamic Threshold`) & Gắn cờ Bất định (`Entropy/Margin`)

- **Phụ trách:** Hải (Trưởng nhóm)
- **Tham chiếu L1:** `01-architecture-and-ports.md`, `02-database-polyglot.md`, `03-api-rabbitmq-stomp-contract.md`

---

## 1. Mục tiêu
Xây dựng bộ não ra quyết định dùng chung trong `ai-service/` cho cả Ảnh (`ImagePlugin`) và Video (`VideoPlugin`): tính điểm bạo lực có trọng số $S_{\text{viol}}$, áp dụng ngưỡng động theo `sender_trust_score`, tự phát hiện ca AI phân vân (Entropy/Margin) và sinh bản đồ nhiệt **Grad-CAM** lưu MinIO.

## 2. Luồng xử lý & Công thức Toán học
1. **Tính Điểm Bạo lực Tổng hợp ($S_{\text{viol}}$) & Chống bắt oan ảnh sạch:**
   - Vector Softmax 4 lớp: $\mathbf{P} = [P_{\text{Safe}}, P_{\text{Blood}}, P_{\text{Weapon}}, P_{\text{Fighting}}]$.
   - Trọng số mặc định: $\omega_{\text{Blood}} = 1.15$, $\omega_{\text{Weapon}} = 1.10$, $\omega_{\text{Fighting}} = 1.00$:
     $$S_{\text{viol}} = \min\Big(1.0,\; \max\big(1 - P_{\text{Safe}},\; \max_{c \in \mathcal{C}_{\text{viol}}} (\omega_c \cdot P_c)\big)\Big)$$
   - Tách rõ `predictedClass = argmax(P)` (gồm cả `Safe`) và `dominantViolationClass` ($c^* = \arg\max_{c \in \mathcal{C}_{\text{viol}}} \omega_c P_c$).
   - **Guard chống giữ oan ảnh sạch khi `trust_score` thấp:** Nếu $P_{\text{Safe}} \ge 0.70$ (mô hình tự tin cao là an toàn), ép `action = SAFE` bất kể ngưỡng động bị hạ xuống `0.263`.
2. **Ngưỡng Quyết định Động theo `sender_trust_score` ($T_u \in [0, 100]$):**
   - Khi $T_u \ge 80$: $\Delta_{\text{trust}} = 0$.
   - Khi $20 \le T_u < 80$: $\Delta_{\text{trust}} = 0.25 \cdot \min\left(1.0, \frac{80 - T_u}{60}\right)$.
   - Ngưỡng server ($\theta_{\text{blur}}^{(0)} = 0.45$, $\theta_{\text{block}}^{(0)} = 0.80$):
     $$\theta_{\text{blur}}(u) = \text{clip}(\theta_{\text{blur}}^{(0)} - \Delta_{\text{trust}}, 0.20, 0.45), \quad \theta_{\text{block}}(u) = \text{clip}(\theta_{\text{block}}^{(0)} - \Delta_{\text{trust}}, 0.55, 0.80)$$
   - Phân loại `action`:
     - $S_{\text{viol}} \ge \theta_{\text{block}}(u)$ → `BLOCKED`
     - $\theta_{\text{blur}}(u) \le S_{\text{viol}} < \theta_{\text{block}}(u)$ → `PREMOD_HOLD` nếu $T_u < 50$, ngược lại `BLURRED`
     - $S_{\text{viol}} < \theta_{\text{blur}}(u)$ → `SAFE`
3. **Đo Độ Bất định (`Uncertainty Sampling` — Ranh giới `Safe` vs `Bạo lực`):**
   - Shannon Entropy chuẩn hóa: $H_{\text{norm}}(\mathbf{P}) = -\frac{1}{\ln 4}\sum_{c} P_c \ln(P_c + 10^{-12}) \in [0, 1]$.
   - Margin ranh giới An toàn/Bạo lực: $M_{\text{sv}}(\mathbf{P}) = \left|P_{\text{Safe}} - \max_{c \in \mathcal{C}_{\text{viol}}} P_c\right|$.
   - Chỉ gắn cờ `is_uncertain = True` khi **$P_{\text{Safe}} \ge 0.20$** và ($H_{\text{norm}} \ge \tau_{\text{entropy}} (0.75)$ hoặc $M_{\text{sv}} \le \tau_{\text{margin}} (0.15)$) — tránh gắn cờ nhầm các ca chắc chắn bạo lực ($P_{\text{Safe}} < 0.20$) nhưng chồng lấn giữa 2 lớp bạo lực (vd `Blood 48%` vs `Fighting 46%`).
4. **Grad-CAM (`xai/gradcam_engine.py`) & On-demand Fallback:**
   - Chỉ kích hoạt lúc quét ban đầu khi `action != SAFE` hoặc `is_uncertain == True` (tối ưu hiệu năng).
   - **On-demand fallback khi Cache Hit:** Nếu ảnh từng qua với user uy tín cao (`SAFE`, `gradcam_key = null`) nhưng khi áp ngưỡng động cho user uy tín thấp lại ra `PREMOD_HOLD`/`BLURRED`/`BLOCKED`, Worker gọi `GradCamEngine` sinh bù heatmap cho ảnh/peak frame đó (không để Admin mở ticket thiếu Grad-CAM).
   - Tính gradient theo lớp mục tiêu tại tầng conv cuối MobileNetV3 (`features.16.0`), tạo heatmap `cv2.applyColorMap(JET)` phủ lên ảnh gốc (hoặc peak frame toàn cục + từng `seg.peak_frame` trong `violated_segments` của Video), tính `activation_bbox = [x1, y1, x2, y2]` và upload lên MinIO bucket `gradcam-heatmaps`.
   - Khi `AI_INFERENCE_MODE=mock` (chưa có `.pth`), sinh heatmap giả lập hợp lệ trên ảnh gốc để giữ thông suốt pipeline.

## 3. Đầu vào / Đầu ra
- **Input:** `probs`, `image_bytes` (hoặc `peak_frame_bytes`), `sender_trust_score`, `global_config`.
- **Output:** `DynamicDecisionResult` (`action`, `violation_score`, `dynamic_theta_blur`, `dynamic_theta_block`, `entropy`, `margin`, `is_uncertain`, `gradcam_key`, `activation_bbox`).

## 4. Edge Cases
- Xác suất có phần tử `0.0`: luôn cộng $\epsilon = 10^{-12}$ trước `ln` để tránh `NaN`.
- Ảnh đầu vào không phải RGB (RGBA / Grayscale) → convert sang RGB trước khi overlay Grad-CAM.
- Lỗi sinh Grad-CAM hoặc lỗi upload MinIO → log cảnh báo và trả `gradcam_key = null` chứ **không** làm rớt kết quả phân loại `action`.

## 5. File được phép đụng
- `ai-service/core/` (`config.py`, `base_plugin.py`, `rabbitmq_client.py`, `minio_client.py`, `redis_sha256_cache.py`)
- `ai-service/xai/` (`dynamic_threshold.py`, `uncertainty_metrics.py`, `gradcam_engine.py`)
- `ai-service/schemas.py`, `ai-service/main.py`
- `ai-service/tests/test_xai_threshold_and_uncertainty.py`

## 6. Tiêu chí kiểm chứng (DoD & Unit Tests)
- `pytest` (`test_xai_threshold_and_uncertainty.py`):
  - Kiểm chứng bảng số mẫu `trust_score = 100 / 60 / 35` với $S_{\text{viol}} = 0.65$ khớp tuyệt đối L1/SDD (`theta_blur = 0.45 / 0.367 / 0.263`, `theta_block = 0.80 / 0.717 / 0.613`).
  - Kiểm chứng `[0.95, 0.02, 0.02, 0.01]` → `is_uncertain = False`; `[0.46, 0.43, 0.07, 0.04]` → `is_uncertain = True`; `[0.04, 0.48, 0.02, 0.46]` → `is_uncertain = False` (`action = BLOCKED`); `[0.73, 0.27, 0.0, 0.0]` với `trust_score = 35` → `action = SAFE` (không bị hold oan).
  - Kiểm chứng Grad-CAM mock/real tạo ra ảnh overlay hợp lệ và bbox nằm trong kích thước ảnh.
