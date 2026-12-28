import { createApp } from "./app.mjs";
const { app } = createApp();
app.listen(
  Number(process.env.PORT ?? 5191),
  process.env.HOST ?? "127.0.0.1",
  () => console.log("Reading API ready on port " + (process.env.PORT ?? 5191)),
);
