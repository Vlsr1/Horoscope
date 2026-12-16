---
name: docker-local
description: "Локальное окружение и Docker Compose, сеть, volumes и конфигурация. Не разворачивать публично."
---

# docker-local

## Перед началом
Прочитай корневой AGENTS.md и относящиеся к задаче docs/REQUIREMENTS.md, docs/DECISIONS.md. Не решай открытые вопросы за владельца.

## Порядок работы
D06 согласован; уточни D07, проверь Windows/PowerShell и Node/Docker/Compose. Подготовь web и bot, минимальные Dockerfiles, внутренний HTTP, health/readiness с учётом фактических контрактов, постоянный mount только у Backend. Передавай каждому сервису только нужные секреты; не копируй .env; настройки DeepSeek храни только в закрытом persistent хранилище Backend. Не открывай лишние порты; не удаляй volumes.

## Проверка и результат
docker compose config (не выводить секреты), build/up при наличии окружения, restart persistence, проверка логов с редактированием секретов.
Укажи изменённые файлы, реально выполненные проверки и ограничения.
