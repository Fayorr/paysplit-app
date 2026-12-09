import { createApp } from "./app.js";
import { startPaydayAutorun } from "./modules/payday-runs/payday-autorun.js";

const port = Number(process.env.PORT ?? 4000);
const host = process.env.HOST ?? "127.0.0.1";

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer from 1 to 65535.");
}

createApp().listen(port, host, () => {
  console.info(`PaySplit API listening on http://${host}:${port}`);
  startPaydayAutorun();
});
