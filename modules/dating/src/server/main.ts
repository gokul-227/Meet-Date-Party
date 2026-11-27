import { buildApp } from "./app.ts";
import { pool } from "./db.ts";
const app = await buildApp();
await app.listen({
  host: process.env.HOST || "127.0.0.1",
  port: Number(process.env.PORT || 3079),
});
console.log("Pairly API http://127.0.0.1:" + (process.env.PORT || 3079));
for (const sig of ["SIGTERM", "SIGINT"] as const)
  process.on(sig, async () => {
    await app.close();
    await pool.end();
    process.exit(0);
  });
