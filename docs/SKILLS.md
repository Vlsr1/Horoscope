# Каталог skills и агентов

Локальные skills доступны из `.agents/skills/`. В Codex CLI можно указать `$имя-skill` или открыть `/skills`.

| Skill | Назначение |
|---|---|
| `$plan-mvp` | Планирование этапа MVP и разрешение открытых требований. Не использовать для мелких исправлений без изменения контракта. |
| `$backend-api` | Реализация Express API, московской даты, HTTP-контракта и состояний. Не использовать для UI. |
| `$json-storage` | JSON-хранилище прогнозов, черновиков, предпочтений и статистики. Не использовать для браузерного хранения. |
| `$frontend-ui` | React UI, колесо зодиака, адаптивность, RU/EN и доступность. Не менять Backend-контракт. |
| `$telegram-bot` | Telegram-команды, меню выбора и сохранение предпочтений через Backend. Не обращаться к DeepSeek. |
| `$deepseek-generation` | Промпт DeepSeek, модель, JSON-ответ, retries и mock клиента. Не применять для генерации изображений. |
| `$scheduler-publication` | Расписание 12:00 MSK, startup catch-up, блокировка генерации, черновик и публикация. |
| `$admin-security` | Админ-панель, авторизация, предпросмотр, статистика и проверка секретов. |
| `$docker-local` | Локальное окружение и Docker Compose, сеть, volumes и конфигурация. Не разворачивать публично. |
| `$qa-mvp` | Регрессия, интеграция, mock и приёмка MVP; использовать после значимых изменений. |
| `$review-security` | Независимый review кода, контрактов, утечек секретов и надёжности. |
| `$demo-docs` | Подготовка README, демонстрации учебного проекта и объяснения промптов. |

| `$deepseek-settings` | Настройка DeepSeek API и безопасное хранение ключа. |
| `$zodiac-assets` | Создание и импорт 12 статических изображений. |

## Агенты

| Агент | Роль | Skills |
|---|---|---|
| `architect` | Архитектура и согласование контрактов, только анализ по умолчанию. | plan-mvp |
| `backend_dev` | Express, JSON, расписание и серверная публикация. | backend-api, json-storage, scheduler-publication, admin-security, deepseek-settings |
| `frontend_dev` | React, локализация и адаптивный UI. | frontend-ui, zodiac-assets, deepseek-settings |
| `bot_dev` | Telegram и интеграция с Backend. | telegram-bot |
| `ai_engineer` | DeepSeek, промпт, валидация и ограниченные повторные запросы. | deepseek-generation, deepseek-settings |
| `devops` | Docker, локальное окружение и воспроизводимый запуск. | docker-local |
| `qa_engineer` | Независимая проверка MVP и воспроизведение дефектов. | qa-mvp |
| `security_reviewer` | Read-only review безопасности и корректности. | review-security |

## Опциональные системные skills
`$skill-creator` для дальнейшего создания skills; `$skill-installer` для установки доступных готовых skills. Проверить наличие в своём клиенте. Они не входят в этот архив. Context7 и Playwright — MCP, не skills; см. MCP.md.
