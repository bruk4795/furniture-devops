#!/usr/bin/env bash
set -u

APP=${APP_URL:-http://127.0.0.1:3000}
PROM=${PROMETHEUS_URL:-http://127.0.0.1:9090}
GRAFANA=${GRAFANA_URL:-http://127.0.0.1:3001}
ok=0
fail=0

get() {
  curl --fail --silent --show-error --max-time 5 "$1"
}

check() {
  local label=$1 url=$2 pattern=$3 body
  if body=$(get "$url") && grep -Eq "$pattern" <<<"$body"; then
    printf '[OK] %s\n' "$label"
    ok=$((ok + 1))
  else
    printf '[FAIL] %s\n' "$label"
    fail=$((fail + 1))
  fi
}

check 'Приложение отвечает' "$APP/" 'МебельДом'
check 'PostgreSQL подключён' "$APP/health" '"db"[[:space:]]*:[[:space:]]*"up"'
check 'Метрики доступны' "$APP/metrics" '^# TYPE http_requests_total counter'
check 'API заказов работает' "$APP/api/furniture-orders" '^\['
targets=$(get "$PROM/api/v1/targets?state=active" || true)
up=$(grep -Eo '"health"[[:space:]]*:[[:space:]]*"up"' <<<"$targets" | wc -l | tr -d '[:space:]')
if [[ $up -eq 3 ]]; then
  printf '[OK] Prometheus: UP 3/3\n'
  ok=$((ok + 1))
else
  printf '[FAIL] Prometheus: UP %s/3\n' "$up"
  fail=$((fail + 1))
fi
check 'Grafana отвечает' "$GRAFANA/api/health" '"database"[[:space:]]*:[[:space:]]*"ok"'

if logs=$(docker compose logs --no-color app 2>/dev/null); then
  errors=$(grep -c '"level":"error"' <<<"$logs" || true)
  printf 'Ошибок в логах приложения: %s\n' "$errors"
fi
printf 'Итого: OK=%d, FAIL=%d\n' "$ok" "$fail"
[[ $fail -eq 0 ]]
