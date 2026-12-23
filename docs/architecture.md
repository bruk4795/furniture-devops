# Архитектура «МебельДома»

## Локальный стенд

```mermaid
flowchart LR
    Client["Клиент API"] -->|"HTTP :3000"| App["Node.js · app"]
    App -->|"SQL :5432"| DB["PostgreSQL 16"]
    DB --- Volume[("postgres_data")]
    Prom["Prometheus :9090"] -->|"GET /metrics"| App
    Prom -->|"GET /metrics"| Node["Node Exporter :9100"]
    Prom -->|"Самосбор метрик"| Prom
    Graf["Grafana :3001"] -->|"PromQL"| Prom
    Prom --> Alerts["AppDown · HighErrorRate"]
```

Первая проверка PostgreSQL включает запуск приложения. Маршрут `/health` проверяет доступность БД при каждом запросе. Если БД недоступна, он отвечает 503, а `/metrics` остаётся доступен, пока работает Node.js. Prometheus собирает данные раз в 15 секунд. Алерт `AppDown` переходит в `firing` после минуты с `up{job="app"} == 0`.

## Путь изменения

```mermaid
flowchart LR
    Feature["feature/*"] -->|"PR · lint и test"| Dev["develop"]
    Dev --> Release["release/1.0.0"]
    Release -->|"PR · lint и test"| Main["main · v1.0.0"]
    Main -->|"push"| Lint["lint"]
    Lint --> Test["test · PostgreSQL 16"]
    Test --> Build["build-and-push"]
    Build --> GHCR["GHCR · sha и latest"]
    GHCR -->|"pull"| Ansible["Ansible · localhost"]
    Ansible --> Deploy["Compose · /opt/furniture"]
```

Docker Hub хранит ручной выпуск `1.0` и `latest`. GHCR хранит образы, собранные GitHub Actions для Linux amd64 и arm64. Ansible может развернуть конкретный тег SHA через `image_tag`. Node Exporter на Docker Desktop отображает метрики Linux-среды контейнера. API и панели мониторинга доступны только на локальном интерфейсе хоста.
