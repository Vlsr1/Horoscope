# Horoscope v0.3 — инструкция запуска

Инструкция для Windows и PowerShell. Все команды выполняются из корневого каталога проекта `Horoscope`, рядом с `package.json`.

## 1. Подготовка

Для локального запуска сайта необходим Node.js 24 и npm. Для Telegram нужен доступ в интернет, а для контейнерного варианта — Docker Desktop с Linux-контейнерами. На разработку и автоматические тесты реальные ключи не требуются.

```powershell
node --version
npm.cmd --version
npm.cmd ci
npm.cmd test
```

Для PowerShell используются команды `npm.cmd`, чтобы не зависеть от политики запуска скриптов.

Создайте локальный файл окружения, сохранив уже существующий файл.

```powershell
if (-not (Test-Path -LiteralPath '.env')) {
    Copy-Item -LiteralPath '.env.example' -Destination '.env'
}
```

Откройте `.env` в редакторе и заполните нужные поля. Для первого запуска сайта можно оставить все ключи пустыми.

| Переменная | Назначение |
|---|---|
| `ADMIN_PASSWORD` | Пароль для локальной админ-панели. Задайте его самостоятельно. |
| `DEEPSEEK_SETTINGS_MASTER_KEY` | Мастер-ключ для шифрования API-ключа, который сохраняется через админ-панель. |
| `DEEPSEEK_API_KEY` | Необязательный начальный ключ DeepSeek, если настройки ещё не сохранены. |
| `DEEPSEEK_MODEL` | Идентификатор выбранной владельцем модели DeepSeek. |
| `TELEGRAM_BOT_TOKEN` | Токен бота, полученный в Telegram через BotFather. |
| `BOT_BACKEND_TOKEN` | Один случайный серверный токен для связи бота с Backend. |
| `BOT_BACKEND_URL` | Необязательный адрес Backend для локального бота. |
| `PORT` | Порт локального Backend, по умолчанию `3000`. |
| `TZ` | Часовой пояс приложения. Московские даты вычисляются Backend в `Europe/Moscow`. |

Настоящие значения вводятся локально и хранятся вне Git. Обсуждение или публикация проекта не требуют раскрытия секретов.

## 2. Сайт на тестовом прогнозе

Для первого показа используйте подготовленную синтетическую подборку. Если в каталоге данных уже сохранена реальная модель и ключ DeepSeek, для полностью изолированной демонстрации используйте раздел 6.

Выполните копирование тестовых данных под текущей московской датой. Если публикация уже существует, копирование завершится ошибкой, а существующий файл сохранится.

```powershell
$date = [TimeZoneInfo]::ConvertTimeBySystemTimeZoneId(
    [DateTimeOffset]::UtcNow, 'Russian Standard Time'
).ToString('yyyy-MM-dd')
$dir = New-Item -ItemType Directory -Force -Path 'web/data/forecasts'
$source = (Resolve-Path 'tests/fixtures/forecast-example.json').Path
[IO.File]::Copy($source, (Join-Path $dir.FullName "prognoz_$date.json"))
```

Соберите сайт и запустите Backend.

```powershell
npm.cmd run build:web
npm.cmd start
```

Откройте в браузере:

- `http://127.0.0.1:3000/` — сайт с 12 знаками на RU/EN.
- `http://127.0.0.1:3000/admin` — вход администратора.

Backend при старте и в 12:00 по Москве проверяет наличие прогноза. Если есть валидная сегодняшняя публикация, она сохраняется. Если ключ и модель заданы и сегодняшней публикации нет, Backend может выполнить автоматическую генерацию DeepSeek.

Во втором окне PowerShell можно проверить API.

```powershell
Invoke-RestMethod http://127.0.0.1:3000/api/status
Invoke-RestMethod http://127.0.0.1:3000/api/horoscopes/pisces |
    ConvertTo-Json -Depth 6
```

Сервер остановится при нажатии `Ctrl+C` в окне, где он запущен.

### Режим разработки сайта

Если меняете React-интерфейс, оставьте Backend запущенным и откройте второе окно PowerShell.

```powershell
npm.cmd run dev:web
```

Сайт открывается на `http://127.0.0.1:5173/`, админ-панель — на `http://127.0.0.1:5173/admin`. Если локальный Backend запущен на другом порту, задайте ту же переменную `PORT` в окне Vite.

## 3. Админ-панель и DeepSeek

1. В локальном файле `.env` задайте `ADMIN_PASSWORD`. Если Backend уже запущен, перезапустите его.
2. Откройте `/admin` на том же адресе, что и сайт, и войдите по паролю.
3. В разделе «Промпт» можно редактировать и сохранять текст для следующих генераций даже без ключа DeepSeek.
4. Для сохранения API-ключа из меню сгенерируйте мастер-ключ. Команда помещает случайное значение в буфер обмена.

   ```powershell
   node -p "require('node:crypto').randomBytes(32).toString('base64')" | Set-Clipboard
   ```

   Вставьте значение в поле `DEEPSEEK_SETTINGS_MASTER_KEY` в `.env` и перезапустите Backend. Сохраните этот мастер-ключ для восстановления настроек.

5. Когда у вас будет ключ DeepSeek, откройте раздел «DeepSeek», введите model ID и новый API-ключ, нажмите «Сохранить настройки». Сохранение не запускает генерацию.
6. В разделе «Черновик» запускайте ручную генерацию только когда готовы к обращению во внешний API. Просмотрите все знаки в обеих локалях, установите флажок подтверждения и нажмите «Опубликовать».
7. В разделе «Статистика» видны режим, дата, число попыток и результат последней генерации.

Если реальный ключ пока отсутствует, для проверки ручной генерации используйте изолированный пример из раздела 6. Он воспроизводит цепочку с подставным ответом. Живой сценарий DeepSeek ещё не проверен.

## 4. Telegram-бот

1. Создайте собственного бота в Telegram командой `/newbot` у `@BotFather`. Сохраните токен в локальном `.env` как `TELEGRAM_BOT_TOKEN`. [Официальная инструкция Telegram](https://core.telegram.org/bots/tutorial#obtain-your-bot-token)
2. Сгенерируйте отдельный случайный токен Backend.

   ```powershell
   node -p "require('node:crypto').randomBytes(32).toString('hex')" | Set-Clipboard
   ```

   Вставьте его в `BOT_BACKEND_TOKEN` того же файла окружения.
3. Запустите Backend командой `npm.cmd start`. При изменении `.env` уже работающий Backend следует перезапустить.
4. Во втором окне PowerShell выполните:

   ```powershell
   npm.cmd run start:bot
   ```

5. В Telegram откройте своего бота и отправьте `/start`. Выберите знак и язык. Команда `/horoscope` выдаёт сохранённый прогноз, а `/sign` позволяет сменить знак. Кнопки RU/EN меняют язык.

Бот и Backend могут работать одновременно с сайтом. Для работы реального бота нужны интернет и включённый компьютер. Остановка обоих процессов выполняется через `Ctrl+C` в соответствующих окнах.

Транспорт и настройки проверены на подставных Telegram-обновлениях. Для итоговой приёмки нужно проверить живой бот после получения токена.

## 5. Docker Compose

При установленном и запущенном Docker Desktop в режиме Linux-контейнеров проверьте команды:

```powershell
docker --version
docker compose version
docker compose config --quiet
```

Остановите локальный Backend на порту 3000. Затем из корня проекта запустите только web-сервис.

```powershell
docker compose up --build -d web
docker compose ps
Invoke-RestMethod http://127.0.0.1:3000/api/status
```

Сайт и админ-панель находятся по обычным адресам на порту 3000. Каталог `web/data` подключён с компьютера к web. Существующие прогнозы, предпочтения и настройки становятся доступны Backend.

Когда токен Telegram настроен и вы готовы к живому запуску, добавьте второй контейнер:

```powershell
docker compose up --build -d bot
docker compose ps
```

Бот обращается к web по внутреннему адресу `http://web:3000` после успешной проверки готовности web. Проверка сохранения данных и остановка сервисов:

```powershell
docker compose restart web
Invoke-RestMethod http://127.0.0.1:3000/api/status
docker compose stop
```

Контейнерная конфигурация подготовлена и проверена статически. Docker CLI отсутствовал в среде разработки, поэтому команды сборки и запуска предстоит проверить после установки Docker Desktop.

## 6. Изолированная демонстрация без реальных ключей

Этот вариант позволяет вручную показать работающий сайт, админ-панель, предыдущую публикацию, редактор промпта, генерацию и публикацию, используя исключительно тестовые данные. Временная папка автоматически очищается при штатной остановке. Рабочий каталог `web/data` и реальный `.env` при этом не используются.

Сначала соберите сайт.

```powershell
npm.cmd run build:web
```

Затем вставьте весь следующий блок в PowerShell. Используется подготовленная подборка с фиксированной демонстрационной датой 17 декабря 2026 года. Подставной ответ возвращает тот же тестовый набор.

```powershell
@'
import { once } from "node:events";
import { mkdir, mkdtempDisposable, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createBackendRuntime } from "./web/backend/runtime.mjs";

await using data = await mkdtempDisposable(join(tmpdir(), "horoscope-demo-"));
const fixture = await readFile("tests/fixtures/forecast-example.json", "utf8");
const forecasts = join(data.path, "forecasts");
await mkdir(forecasts);
await writeFile(join(forecasts, "prognoz_2026-12-16.json"), fixture);

const runtime = createBackendRuntime({
  dataDirectory: data.path,
  now: () => new Date("2026-12-17T09:00:00Z"),
  env: {
    ADMIN_PASSWORD: "demo-only",
    DEEPSEEK_MODEL: "demo-model",
    DEEPSEEK_API_KEY: "demo-key"
  },
  fetcher: async () => Response.json({
    choices: [{ finish_reason: "stop", message: { content: fixture } }]
  })
});

const server = runtime.app.listen(3001, "127.0.0.1");
await once(server, "listening");
process.once("SIGINT", () => server.close());
process.once("SIGTERM", () => server.close());
console.log("Demo: http://127.0.0.1:3001/");
await once(server, "close");
'@ | node --input-type=module
```

Далее откройте `http://127.0.0.1:3001/`. На сайте будет показан прогноз за 16 декабря с пометкой предыдущей публикации. Войдите в `http://127.0.0.1:3001/admin` с демонстрационным паролем `demo-only`. Сохраните любой тестовый промпт, вызовите генерацию черновика, просмотрите RU/EN и подтвердите публикацию. Сайт после обновления покажет уже 17 декабря. В демонстрации используется синтетический текст, подготовленный заранее.

Для проверки Telegram и ограничений генерации без сети запустите в другом окне PowerShell:

```powershell
node --test tests/telegram-transport.test.mjs tests/telegram-handlers.test.mjs tests/telegram-backend.test.mjs
node --test tests/forecast-generation.test.mjs tests/deepseek-client.test.mjs
node --test 'tests/publication*.test.mjs' tests/backend-runtime.test.mjs
```

Эти команды проверяют реальную маршрутизацию Telegraf на подставных обновлениях, обработку валидных и невалидных ответов DeepSeek, лимит попыток и публикацию. Внешние службы не вызываются.

## 7. Что проверить при проблемах

| Симптом | Действие |
|---|---|
| PowerShell блокирует `npm` | Используйте `npm.cmd`. |
| Порт 3000 уже занят | Остановите ранее запущенный Backend либо задайте другой локальный `PORT`. |
| API прогнозов возвращает 404 | Проверьте `/api/status` и наличие валидной публикации. Для примера создайте тестовый файл по разделу 2. |
| Админка сообщает о недоступности | Проверьте `ADMIN_PASSWORD`, перезапустите Backend и используйте тот же локальный адрес сайта и админки. |
| Не удаётся сохранить ключ DeepSeek | Проверьте, задан ли корректный `DEEPSEEK_SETTINGS_MASTER_KEY` и перезапущен Backend. |
| Бот не отвечает | Проверьте запуск Backend и бота, настройки токенов, доступность интернета и отсутствие второго экземпляра этого бота. |
| Команда `docker` не найдена | Docker Desktop ещё нужно установить или обеспечить доступность CLI. До этого используйте локальный запуск Node.js. |

Техническое описание проекта находится в [PROJECT.md](PROJECT.md), схемы HTTP — в [API.md](API.md), оставшиеся проверки — в [ACCEPTANCE.md](ACCEPTANCE.md).
