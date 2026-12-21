# MCP для Codex в VS Code / Windows

Оба сервера согласованы. В текущем `.codex/config.toml` Context7 запускается через npm-пакет `@upstash/context7-mcp`, Playwright MCP — через `@playwright/mcp` с отдельным браузерным профилем (isolated). Их инструменты использовались в ходе разработки. При открытии доверенного проекта Codex может запросить разрешение запуска npm. Проверить конфигурацию и происхождение пакетов перед подтверждением.

В VS Code откройте настройки расширения Codex и конфигурацию MCP, проверьте наличие обоих серверов, перезапустите сеанс при необходимости. При установленном CLI `codex mcp list` показывает настроенные серверы. Для проверки подключения выполните запрос документации через Context7 и откройте локальную тестовую страницу через Playwright. На Windows для npm shim используется `cmd.exe /d /c npx`. Если npm отсутствует в PATH, исправьте PATH. Ключи MCP при необходимости храните в личном окружении.

Context7 — только документация библиотек; не отправлять приватный код, ключи или персональные данные. Playwright — тесты локального UI на localhost, изолированный профиль, тестовые данные; не использовать личный профиль/реальные учётные записи. Версия `@latest` — стартовый вариант, при первом успешном запуске зафиксировать проверенную версию пакета. MCP не входят в runtime приложения. Если не работают, отметить ограничение и использовать документацию/ручные тесты.

Источники:
- https://developers.openai.com/codex/mcp
- https://developers.openai.com/codex/config-reference
- https://github.com/upstash/context7/blob/master/docs/clients/codex.mdx
- https://github.com/upstash/context7/tree/master/plugins/agent-plugins/context7
- https://github.com/microsoft/playwright-mcp
