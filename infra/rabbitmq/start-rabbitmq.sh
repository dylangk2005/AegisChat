#!/bin/sh
set -eu

docker-entrypoint.sh rabbitmq-server &
RMQ_PID=$!
trap 'kill -TERM "$RMQ_PID" 2>/dev/null || true; wait "$RMQ_PID"' TERM INT

until su-exec rabbitmq rabbitmq-diagnostics -q check_running >/dev/null 2>&1; do
  sleep 1
done

su-exec rabbitmq rabbitmqctl import_definitions /etc/rabbitmq/definitions.json --skip-if-unchanged >/dev/null

USER="${RABBITMQ_DEFAULT_USER:-aegis_rmq}"
PASS="${RABBITMQ_DEFAULT_PASS:-aegis_rmq_pass_change_me}"
if su-exec rabbitmq rabbitmqctl list_users -q | awk '{print $1}' | grep -qx "$USER"; then
  su-exec rabbitmq rabbitmqctl change_password "$USER" "$PASS" >/dev/null
else
  su-exec rabbitmq rabbitmqctl add_user "$USER" "$PASS" >/dev/null
  su-exec rabbitmq rabbitmqctl set_user_tags "$USER" administrator >/dev/null
  su-exec rabbitmq rabbitmqctl set_permissions -p / "$USER" ".*" ".*" ".*" >/dev/null
fi

wait "$RMQ_PID"
