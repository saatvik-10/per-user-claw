import { createHmac, randomUUID } from "node:crypto";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { Sandbox } from "e2b";
import { audit, db, getAudit } from "../audit";
import { evaluateGate } from "./gate";

const required = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
};

const templateId = process.env.E2B_TEMPLATE_ID ?? "agentropic-openclaw-node24";
const timeoutMs = Number(process.env.SANDBOX_TIMEOUT_MS ?? 1_800_000);
const maxInstances = Number(process.env.MAX_CONCURRENT_INSTANCES ?? 2);
const messageTimeoutMs = Number(process.env.MESSAGE_TIMEOUT_MS ?? 120_000);
const app = new Hono();
const gatewayToken = (instanceId: string) =>
  createHmac("sha256", required("GATEWAY_TOKEN_SECRET"))
    .update(instanceId)
    .digest("base64url");

type InstanceRow = {
  id: string;
  sandbox_id: string | null;
  gateway_host: string | null;
  created_at: string;
  status: "creating" | "running" | "error";
};

const findInstance = db.query<InstanceRow, [string]>(
  "SELECT id, sandbox_id, gateway_host, created_at, status FROM instances WHERE id = ?",
);

function loadInstance(id: string) {
  return findInstance.get(id);
}

app.get("/health", (c) => c.json({ ok: true }));

app.post("/instances", async (c) => {
  if (!process.env.OPENROUTER_API_KEY) {
    return c.json({ error: "OPENROUTER_API_KEY is not configured" }, 503);
  }
  if (!process.env.E2B_API_KEY) {
    return c.json({ error: "E2B_API_KEY is not configured" }, 503);
  }
  if ((process.env.GATEWAY_TOKEN_SECRET?.length ?? 0) < 32) {
    return c.json({ error: "GATEWAY_TOKEN_SECRET must contain at least 32 characters" }, 503);
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 60_000 || !Number.isSafeInteger(maxInstances) || maxInstances < 1) {
    return c.json({ error: "Invalid sandbox timeout or concurrency configuration" }, 500);
  }

  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const reserve = db.transaction(() => {
    const active = db
      .query<{ count: number }, []>(
        "SELECT count(*) AS count FROM instances WHERE status IN ('creating', 'running')",
      )
      .get()!.count;
    if (active >= maxInstances) return false;
    db.query("INSERT INTO instances(id, created_at, status) VALUES (?, ?, 'creating')").run(id, createdAt);
    return true;
  });

  if (!reserve()) return c.json({ error: "Concurrent instance limit reached" }, 429);
  audit(id, "lifecycle", "create", { templateId, timeoutMs }, "allowed");

  let sandbox: Sandbox | undefined;
  try {
    sandbox = await Sandbox.create(templateId, {
      timeoutMs,
      metadata: { instanceId: id },
      envs: {
        OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
        ...(process.env.GROQ_API_KEY ? { GROQ_API_KEY: process.env.GROQ_API_KEY } : {}),
        OPENCLAW_GATEWAY_TOKEN: gatewayToken(id),
      },
      network: {
        allowOut: ["openrouter.ai", "api.groq.com"],
        allowPublicTraffic: true,
      },
    });

    const host = sandbox.getHost(18789);
    db.query("UPDATE instances SET sandbox_id = ?, gateway_host = ?, status = 'running' WHERE id = ?")
      .run(sandbox.sandboxId, host, id);
    audit(id, "lifecycle", "started", { sandboxId: sandbox.sandboxId }, "allowed");

    try {
      const probe = await sandbox.commands.run(
        "/usr/local/bin/network-policy-probe.sh",
        { timeoutMs: 8_000 },
      );
      const blocked = probe.stdout.trim() === "EGRESS_BLOCKED";
      audit(id, "network", "egress_probe", { target: "example.com", result: probe.stdout.trim() }, blocked ? "blocked" : "allowed");
    } catch (error) {
      audit(id, "network", "egress_probe", { target: "example.com", error: String(error) }, "error");
    }

    return c.json({
      id,
      status: "running",
      gateway: { host, url: `https://${host}`, token: gatewayToken(id) },
      timeoutMs,
    }, 201);
  } catch (error) {
    if (sandbox) await sandbox.kill().catch(() => undefined);
    db.query("UPDATE instances SET status = 'error' WHERE id = ?").run(id);
    audit(id, "lifecycle", "create_failed", { error: String(error) }, "error");
    return c.json({ error: "Sandbox creation failed", instanceId: id }, 502);
  }
});

app.get("/instances/:id", async (c) => {
  const instance = loadInstance(c.req.param("id"));
  if (!instance) return c.json({ error: "Instance not found" }, 404);
  if (!instance.sandbox_id || !instance.gateway_host) {
    return c.json({ id: instance.id, status: instance.status, createdAt: instance.created_at });
  }

  try {
    const sandbox = await Sandbox.connect(instance.sandbox_id);
    const running = await sandbox.isRunning();
    let gatewayHealthy = false;
    if (running) {
      const response = await fetch(`https://${instance.gateway_host}/v1/models`, {
        headers: { Authorization: `Bearer ${gatewayToken(instance.id)}` },
        signal: AbortSignal.timeout(5_000),
      });
      gatewayHealthy = response.ok;
    }
    return c.json({
      id: instance.id,
      status: running ? "running" : "stopped",
      gatewayHealthy,
      createdAt: instance.created_at,
    });
  } catch (error) {
    audit(instance.id, "lifecycle", "health_check", { error: String(error) }, "error");
    return c.json({ id: instance.id, status: "unavailable", gatewayHealthy: false });
  }
});

app.post("/instances/:id/message", async (c) => {
  const instance = loadInstance(c.req.param("id"));
  if (!instance?.gateway_host) return c.json({ error: "Instance not found" }, 404);

  let body: { message?: unknown; conversationId?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Expected a JSON body" }, 400);
  }
  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > 12_000) {
    return c.json({ error: "message must be a non-empty string up to 12000 characters" }, 400);
  }
  if (body.conversationId !== undefined && (typeof body.conversationId !== "string" || !/^[\w-]{1,128}$/.test(body.conversationId))) {
    return c.json({ error: "conversationId must contain 1-128 letters, digits, '_' or '-'" }, 400);
  }

  try {
    const response = await fetch(`https://${instance.gateway_host}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${gatewayToken(instance.id)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openclaw/default",
        user: `conv:${body.conversationId ?? "default"}`,
        messages: [{ role: "user", content: body.message }],
      }),
      signal: AbortSignal.timeout(messageTimeoutMs),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) {
      audit(instance.id, "agent", "message", { status: response.status }, "error");
      return c.json({ error: "OpenClaw gateway request failed", detail: result }, response.status as ContentfulStatusCode);
    }
    audit(instance.id, "agent", "message", { status: response.status }, "allowed");
    return c.json(result);
  } catch (error) {
    audit(instance.id, "agent", "message", { error: String(error) }, "error");
    return c.json({ error: "OpenClaw gateway is unavailable" }, 502);
  }
});

app.post("/instances/:id/actions/simulate", async (c) => {
  const instance = loadInstance(c.req.param("id"));
  if (!instance) return c.json({ error: "Instance not found" }, 404);
  let body: { actionType?: unknown; approved?: unknown };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Expected a JSON body" }, 400);
  }
  if (typeof body.actionType !== "string" || body.actionType.length > 80 || (body.approved !== undefined && typeof body.approved !== "boolean")) {
    return c.json({ error: "actionType must be a string; approved must be a boolean" }, 400);
  }
  const decision = evaluateGate(instance.id, body.actionType, body.approved === true);
  return c.json({ simulated: true, actionType: body.actionType, decision });
});

app.get("/instances/:id/audit", (c) => {
  const instance = loadInstance(c.req.param("id"));
  if (!instance) return c.json({ error: "Instance not found" }, 404);
  return c.json({ instanceId: instance.id, events: getAudit(instance.id) });
});

app.delete("/instances/:id", async (c) => {
  const instance = loadInstance(c.req.param("id"));
  if (!instance) return c.json({ error: "Instance not found" }, 404);
  if (instance.sandbox_id) {
    try {
      await (await Sandbox.connect(instance.sandbox_id)).kill();
    } catch (error) {
      audit(instance.id, "lifecycle", "delete_failed", { error: String(error) }, "error");
      return c.json({ error: "E2B sandbox teardown failed" }, 502);
    }
  }
  audit(instance.id, "lifecycle", "deleted", {}, "allowed");
  db.query("DELETE FROM instances WHERE id = ?").run(instance.id);
  return c.json({ id: instance.id, status: "deleted" });
});

app.onError((error, c) => {
  console.error(error);
  return c.json({ error: "Internal server error" }, 500);
});

const port = Number(process.env.PORT ?? 3000);
Bun.serve({ hostname: "127.0.0.1", port, fetch: app.fetch });
console.log(`API listening on http://127.0.0.1:${port}`);
