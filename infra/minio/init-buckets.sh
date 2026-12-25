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

for bucket in \
  "${MINIO_BUCKET_RAW_MEDIA:-raw-media}" \
  "${MINIO_BUCKET_GRADCAM:-gradcam-heatmaps}" \
  "${MINIO_BUCKET_VIDEO_EVIDENCE:-video-evidence-frames}" \
  "${MINIO_BUCKET_ACTIVE_LEARNING:-active-learning}"
do
  mc mb --ignore-existing "local/$bucket"
  echo "Bucket ready: $bucket"
done

echo "MinIO buckets initialized:"
mc ls local
