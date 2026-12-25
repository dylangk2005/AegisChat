# AI Models Directory (`ai-service/models/`)

> **Không commit** các file `.onnx` hay `.pth` lên Git. Nhóm đồng bộ qua Google Drive chung hoặc bucket `active-learning` trên MinIO.

## File cần đặt tại đây khi chạy `AI_INFERENCE_MODE=onnx`
- `model_v1.0.onnx`: Mô hình MobileNetV3-Large xuất ONNX từ `vision/train_colab.ipynb` (chạy suy luận `< 100ms` trên CPU).
- `model_v1.0.pth`: Checkpoint PyTorch tương ứng dùng cho **Grad-CAM** (`features.16.0`) và **Live Head-Retrain** (`retrain/head_retrainer.py`).
