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
4. `.env.example` — шаблон; только при необходимости `Copy-Item .env.example .env` (не перезаписывать существующий). Секреты вводить локально, не в Codex chat; ключ DeepSeek позже в админ-панели.
5. Проверить MCP по docs/MCP.md; перезапустить Codex. При наличии CLI команды `codex --version` и `codex mcp list` дополнительны, CLI не обязателен для IDE.
6. Открыть Codex и передать docs/START_PROMPT.md. Проверить доступность 14 skills и 8 агентов. Настроить обычные разрешения workspace, не отключать sandbox и подтверждения.

Пока нет package.json, compose.yaml и приложения, не запускать npm install / docker compose up для этого проекта. Их создаст Codex по этапам.
