#!/bin/sh
set -e

MINIO_HOST="http://aegis-minio:9000"
RETRY=0
until mc alias set local "$MINIO_HOST" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null 2>&1; do
  RETRY=$((RETRY + 1))
  if [ "$RETRY" -ge 20 ]; then
    echo "ERROR: MinIO not reachable after 20 attempts."
    exit 1
  fi
  sleep 2
done

RAW_BUCKET="${MINIO_BUCKET_RAW_MEDIA:-raw-media}"
GRADCAM_BUCKET="${MINIO_BUCKET_GRADCAM:-gradcam-heatmaps}"

for bucket in \
  "$RAW_BUCKET" \
  "$GRADCAM_BUCKET" \
  "${MINIO_BUCKET_VIDEO_EVIDENCE:-video-evidence-frames}" \
  "${MINIO_BUCKET_ACTIVE_LEARNING:-active-learning}"
do
  mc mb --ignore-existing "local/$bucket"
  echo "Bucket ready: $bucket"
done

# Upload idempotent demo seed images if mounted
if [ -d /seed-media ] && ls /seed-media/*.jpg >/dev/null 2>&1; then
  mc cp --quiet /seed-media/*.jpg "local/$RAW_BUCKET/seed/"
  echo "Seed raw media uploaded to $RAW_BUCKET/seed/"
fi

if [ -d /seed-media/gradcam ] && ls /seed-media/gradcam/*.jpg >/dev/null 2>&1; then
  mc cp --quiet /seed-media/gradcam/*.jpg "local/$GRADCAM_BUCKET/seed/"
  echo "Seed Grad-CAM heatmaps uploaded to $GRADCAM_BUCKET/seed/"
fi

echo "MinIO buckets initialized:"
mc ls local
