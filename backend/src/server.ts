import { env } from "./config/env.js";
import { createApp } from "./app.js";

createApp().listen(env.port, () => {
  console.log(`API de PLASTIMAD en http://localhost:${env.port}/api`);
});
