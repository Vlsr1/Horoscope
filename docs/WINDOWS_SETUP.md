# Windows + VS Code: запуск разработки

1. Распаковать архив в отдельную папку, например `C:\Projects\Horoscope`. Открыть именно её в VS Code, установить/обновить официальное расширение Codex и войти. Проверить содержимое `.codex` перед доверием workspace.
2. В PowerShell выполнить проверки (это не установка):
```powershell
node --version
npm.cmd --version
git --version
docker --version
docker compose version
```
Node.js 24 LTS. При отсутствии инструмента установить официальный дистрибутив по отдельному согласованию; Docker Desktop должен работать с Linux containers; не предполагать, что WSL2 установлен. `npm.cmd` помогает при блокировке npm.ps1 политикой PowerShell; не ослаблять системную политику исполнения.
3. Если это новый репозиторий и нет существующего `.git`, выполнить `git init`. Не делать push и не создавать remote без разрешения.
4. Выполнить `npm.cmd run setup:local`. Команда создаёт локальный `.env` и отдельные служебные файлы `.env.web` и `.env.shared`, сохраняя уже заданные значения. Пользовательские секреты вводить локально, ключ DeepSeek — в админ-панели.
5. Проверить MCP по docs/MCP.md; перезапустить Codex. При наличии CLI команды `codex --version` и `codex mcp list` дополнительны, CLI не обязателен для IDE.
6. Открыть Codex и передать docs/START_PROMPT.md. Проверить доступность 14 skills и 8 агентов. Настроить обычные разрешения workspace, не отключать sandbox и подтверждения.

Команды установки и запуска Backend и Docker Compose приведены в [README](../README.md).
