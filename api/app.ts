import { Hono } from "hono";
import { ApiError } from "./errors";
import { instanceRoutes } from "./routes/instance.routes";

export const app = new Hono();

app.get("/health", (c) => c.json({ ok: true }));
app.route("/instances", instanceRoutes);
app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json(
      {
        error: error.message,
        ...(error.detail === undefined ? {} : { detail: error.detail }),
      },
      error.status,
    );
  }
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});
