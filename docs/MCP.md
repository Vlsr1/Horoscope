# MCP для Codex в VS Code / Windows

Оба сервера согласованы. `.codex/config.toml` содержит проектную конфигурацию: Context7 через удалённый OAuth endpoint; Playwright MCP через npm и отдельный браузерный профиль (isolated). Не устанавливались и не запускались в пользовательском Windows. При открытии доверенного проекта Codex может запросить авторизацию Context7 или разрешение запуска npm. Проверить конфигурацию и происхождение пакетов перед подтверждением. Не добавлять те же серверы повторно в глобальный config.

В VS Code: откройте настройки расширения Codex и конфигурацию MCP, проверьте наличие обоих серверов, перезапустите сеанс при необходимости. При установленном CLI `codex mcp list` показывает настроенные серверы; `codex mcp login context7` при необходимости авторизует OAuth (проверить поддержку своей версии). Если OAuth не поддерживается, использовать официальную инструкцию Context7; ключ хранить в личном окружении, не в проектном TOML. На Windows для npm shim используется cmd.exe /d /c npx; если npm не в PATH, исправить PATH, не отключать sandbox.

Context7 — только документация библиотек; не отправлять приватный код, ключи или персональные данные. Playwright — тесты локального UI на localhost, изолированный профиль, тестовые данные; не использовать личный профиль/реальные учётные записи. Версия `@latest` — стартовый вариант, при первом успешном запуске зафиксировать проверенную версию пакета. MCP не входят в runtime приложения. Если не работают, отметить ограничение и использовать документацию/ручные тесты.

Источники:
- https://developers.openai.com/codex/mcp
- https://developers.openai.com/codex/config-reference
- https://github.com/upstash/context7/blob/master/docs/clients/codex.mdx
- https://github.com/upstash/context7/tree/master/plugins/agent-plugins/context7
- https://github.com/microsoft/playwright-mcp
