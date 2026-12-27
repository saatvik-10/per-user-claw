import { app } from "./app";

const port = Number(process.env.PORT ?? 3000);
Bun.serve({ hostname: "127.0.0.1", port, fetch: app.fetch });
console.log(`API listening on http://127.0.0.1:${port}`);
