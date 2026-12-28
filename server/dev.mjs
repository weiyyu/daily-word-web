import { spawn } from "node:child_process";
import { createApp } from "./app.mjs";
process.env.ENABLE_DEMO ??= "1";
process.env.NODE_ENV = "development";
const { app, db } = createApp();
const server = app.listen(5191, "127.0.0.1");
const vite = spawn(process.execPath, ["node_modules/vite/bin/vite.js"], {
  stdio: "inherit",
});
function close() {
  vite.kill();
  server.close();
  db.close();
  process.exit();
}
process.on("SIGINT", close);
process.on("SIGTERM", close);
vite.on("exit", close);
