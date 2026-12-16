import { createApp } from "./app.mjs";

const port = Number(process.env.PORT ?? 3000);
const host = "127.0.0.1";
const server = createApp({ botToken: process.env.BOT_BACKEND_TOKEN }).listen(port, host, () => {
  console.log("Horoscope Backend listening on http://" + host + ":" + server.address().port);
});
