# МебельДом — мебель на заказ

Итоговая работа по дисциплине DevOps. **Исмаилов Саид Маратович, группа 3Р1.24.**

Сервис мебельной мастерской регистрирует заказы на кухни и шкафы, хранит их в PostgreSQL и рассчитывает срок готовности. Обычный заказ занимает 720 часов, срочный 336 часов, экспресс 168 часов. Срок вычисляется на сервере.

## Локальный запуск

Требуются Docker Engine или Docker Desktop и Docker Compose v2. Сразу после клонирования создайте секреты для учебного стенда.

```bash
git clone https://github.com/bruk4795/furniture-devops.git
cd furniture-devops
(
  umask 077
  set -o noclobber
  printf 'DB_NAME=app\nDB_USER=app\nDB_PASSWORD=%s\nGRAFANA_PASSWORD=%s\n' \
    "$(openssl rand -hex 24)" "$(openssl rand -hex 24)" > .env
)
chmod 600 .env
docker compose up -d --wait
./scripts/check.sh
```

Команда `docker compose up -d` запускает те же пять сервисов. Флаг `--wait` ждёт их готовности. Для пересборки после изменения кода используйте `docker compose up -d --build --wait`. При `docker compose down` именованные тома сохраняются.

- API [localhost:3000](http://127.0.0.1:3000)
- Prometheus [цели сбора](http://127.0.0.1:9090/targets) и [алерты](http://127.0.0.1:9090/alerts)
- Grafana [дашборд «МебельДом»](http://127.0.0.1:3001/d/furniture/furniture). Локальное чтение доступно без входа. Для администрирования используйте `admin` и значение `GRAFANA_PASSWORD` из вашего `.env`.

```bash
curl -fsS http://127.0.0.1:3000/
curl -fsS http://127.0.0.1:3000/health
curl -fsS http://127.0.0.1:3000/metrics
curl -fsS http://127.0.0.1:3000/api/furniture-orders \
  -H 'Content-Type: application/json' \
  -d '{"client":"Тестовый клиент","item":"Шкаф","modules":3,"urgency":"express"}'
```

| Маршрут | Результат |
| --- | --- |
| `GET /` | Название сервиса |
| `GET /health` | `200`, `{"status":"ok","db":"up"}`, либо `503` при недоступности БД |
| `GET /metrics` | Метрики процесса, `http_requests_total`, `http_request_duration_seconds`, `furniture_orders_created_total` |
| `GET /api/furniture-orders` | Список заказов |
| `POST /api/furniture-orders` | `201` с заказом и рассчитанным `ready_hours`, либо `400` со списком ошибок |
| `GET /api/furniture-orders/:id` | Заказ или `404` |
| `DELETE /api/furniture-orders/:id` | `204` или `404` |

Чтобы проверить `AppDown`, остановите только `app` командой `docker compose stop app`. После перехода алерта в `firing` выполните `docker compose start app`. Подробности в [схемах стенда и выпуска](docs/architecture.md).

## Тесты

```bash
npm ci
npm run lint
npm run test:unit
docker compose -f compose.test.yaml up -d --wait
DB_PORT=55432 DB_NAME=testdb DB_USER=testuser DB_PASSWORD=testpassword npm run test:integration
docker compose -f compose.test.yaml down
```

Интеграционные тесты используют отдельную настоящую PostgreSQL 16. Тестовые учётные данные из этой команды предназначены только для одноразовой базы на loopback.

## Реестры, CI/CD и Git-flow

| Доказательство | Ссылка |
| --- | --- |
| Публичные ветки и релиз | [main](https://github.com/bruk4795/furniture-devops/tree/main), [develop](https://github.com/bruk4795/furniture-devops/tree/develop), [release/1.0.0](https://github.com/bruk4795/furniture-devops/tree/release/1.0.0), [v1.0.0](https://github.com/bruk4795/furniture-devops/releases/tag/v1.0.0) |
| Проверка конвейера | [PR #7](https://github.com/bruk4795/furniture-devops/pull/7), [первый запуск](https://github.com/bruk4795/furniture-devops/actions/runs/51270624634) |
| Экспресс-заказ | [PR #8](https://github.com/bruk4795/furniture-devops/pull/8), [красный запуск](https://github.com/bruk4795/furniture-devops/actions/runs/51270958607), [зелёный запуск](https://github.com/bruk4795/furniture-devops/actions/runs/51271301145) |
| Выпуск | [PR #9 в main](https://github.com/bruk4795/furniture-devops/pull/9), [PR #10 обратно в develop](https://github.com/bruk4795/furniture-devops/pull/10), [сборка релиза](https://github.com/bruk4795/furniture-devops/actions/runs/51271711356) |
| Итоговая работа | [портфолио в develop](https://github.com/bruk4795/furniture-devops/pull/14), [финальный PR в main](https://github.com/bruk4795/furniture-devops/pull/15) |
| GHCR | [furniture-devops](https://github.com/users/bruk4795/packages/container/package/furniture-devops) |
| Docker Hub | [ismasaid/furniture-api](https://hub.docker.com/r/ismasaid/furniture-api/tags), теги `1.0` и `latest` |
| Ansible | [PR #11](https://github.com/bruk4795/furniture-devops/pull/11), [контекст Docker Desktop](https://github.com/bruk4795/furniture-devops/pull/12), [проверка развёртывания](https://github.com/bruk4795/furniture-devops/actions/runs/51273164491) |

GitHub Actions запускает `lint` и затем `test` для PR и push в `main` и `develop`. Эти статусы обязательны для обеих веток, включая администратора. Job `build-and-push` запускается только после успешных тестов и push в `main`. GHCR получает Linux-образы для amd64 и arm64 с тегами `latest`, `sha-<полный SHA>` и `<полный SHA>`. Точный образ релиза:

```bash
docker pull ghcr.io/bruk4795/furniture-devops:sha-899837a22182b054114a1a8d6afec705e2f46cf5
docker pull ismasaid/furniture-api:1.0
```

## Развёртывание из GHCR через Ansible

Плейбук предназначен для localhost и по умолчанию использует каталог `/opt/furniture`. На Ubuntu он установит Docker и Compose v2 при их отсутствии. На macOS для стандартного пути запустите Docker Desktop и добавьте `/opt` в File Sharing, если путь не смонтирован. Перед развёртыванием на тех же портах остановите локальный стенд через `docker compose down`.

```bash
ansible-galaxy collection install -r ansible/requirements.yml
ansible-vault create /абсолютный/путь/к/furniture-secrets.yml
```

В редакторе Vault задайте `ghcr_user` (`bruk4795`), `db_password` и `grafana_password`. В репозитории есть зашифрованный экземпляр `ansible/secrets.yml` рабочего стенда. Для своего запуска укажите собственный Vault-файл.

```bash
ansible-playbook -i ansible/inventory.ini ansible/deploy.yml \
  -K --ask-vault-pass -e vault_file=/абсолютный/путь/к/furniture-secrets.yml
ansible-playbook -i ansible/inventory.ini ansible/deploy.yml \
  -K --ask-vault-pass -e vault_file=/абсолютный/путь/к/furniture-secrets.yml
docker compose -f /opt/furniture/compose.yaml ps
curl -fsS http://127.0.0.1:3000/health
```

Повторный запуск с теми же параметрами должен показать `changed=0`. Для установки определённого выпуска передайте `-e image_tag=sha-899837a22182b054114a1a8d6afec705e2f46cf5`. Плейбук записывает `.env` с режимом `0600`. Проверка на Linux сохранена в Actions. Для локального запуска без записи в `/opt` укажите доступный Docker Desktop абсолютный путь через `-e deploy_dir=...` и `-e deploy_become=false`.

## Портфолио

- Паспорт проекта [DOCX](portfolio/Pasport_proekta_Ismailov.docx) и [PDF](portfolio/Pasport_proekta_Ismailov.pdf).
- Презентация [PPTX](portfolio/Prezentatsiya_Ismailov.pptx) и [PDF](portfolio/Prezentatsiya_Ismailov.pdf).
- [Отчёт со скриншотами этапов 0–13](portfolio/Otchet_Ismailov.pdf).
