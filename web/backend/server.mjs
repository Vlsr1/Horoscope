import { createBackendRuntime } from "./runtime.mjs";

const port = Number(process.env.PORT ?? 3000);
const host = "127.0.0.1";
const runtime = createBackendRuntime();
const server = runtime.app.listen(port, host, () => {
  console.log("Horoscope Backend listening on http://" + host + ":" + server.address().port);
  const scheduler = runtime.startScheduling(() => {
    console.error("Не удалось выполнить проверку расписания прогнозов.");
  });

  function shutdown() {
    scheduler.stop();
    server.close();
  }
  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);
});
