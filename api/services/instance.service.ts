import { randomUUID } from "node:crypto";
import { Sandbox, type Sandbox as E2BSandbox } from "e2b";
import { audit, db } from "../../audit";
import { ApiError } from "../errors";
import type { InstanceRow } from "../types";
import {
  gatewayHealth,
  gatewayPort,
  gatewayToken,
  gatewayUrl,
} from "./gateway.service";

const templateId = process.env.E2B_TEMPLATE_ID ?? "agentropic-openclaw-node24";
const timeoutMs = Number(process.env.SANDBOX_TIMEOUT_MS ?? 1_800_000);
const maxInstances = Number(process.env.MAX_CONCURRENT_INSTANCES ?? 2);

const findInstance = db.query<InstanceRow, [string]>(
  "SELECT id, sandbox_id, gateway_host, created_at, status FROM instances WHERE id = ?",
);

export function getInstance(id: string) {
  const instance = findInstance.get(id);
  if (!instance) throw new ApiError(404, "Instance not found");
  return instance;
}

export async function createInstance() {
  if (!process.env.OPENROUTER_API_KEY)
    throw new ApiError(503, "OPENROUTER_API_KEY is not configured");
  if (!process.env.E2B_API_KEY)
    throw new ApiError(503, "E2B_API_KEY is not configured");
  const tokenSecret = process.env.GATEWAY_TOKEN_SECRET;
  if (!tokenSecret || tokenSecret.length < 32) {
    throw new ApiError(
      503,
      "GATEWAY_TOKEN_SECRET must contain at least 32 characters",
    );
  }
  if (
    !Number.isSafeInteger(timeoutMs) ||
    timeoutMs < 60_000 ||
    !Number.isSafeInteger(maxInstances) ||
    maxInstances < 1
  ) {
    throw new ApiError(
      500,
      "Invalid sandbox timeout or concurrency configuration",
    );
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
    db.query(
      "INSERT INTO instances(id, created_at, status) VALUES (?, ?, 'creating')",
    ).run(id, createdAt);
    return true;
  });
  if (!reserve()) throw new ApiError(429, "Concurrent instance limit reached");

  audit(id, "lifecycle", "create", { templateId, timeoutMs }, "allowed");
  let sandbox: E2BSandbox | undefined;
  try {
    sandbox = await Sandbox.create(templateId, {
      timeoutMs,
      metadata: { instanceId: id },
      envs: {
        OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY,
        ...(process.env.GROQ_API_KEY
          ? { GROQ_API_KEY: process.env.GROQ_API_KEY }
          : {}),
        OPENCLAW_GATEWAY_TOKEN: gatewayToken(id),
      },
      network: {
        allowOut: ["openrouter.ai", "api.groq.com"],
        allowPublicTraffic: true,
      },
    });

    const host = sandbox.getHost(gatewayPort);
    db.query(
      "UPDATE instances SET sandbox_id = ?, gateway_host = ?, status = 'running' WHERE id = ?",
    ).run(sandbox.sandboxId, host, id);
    audit(
      id,
      "lifecycle",
      "started",
      { sandboxId: sandbox.sandboxId },
      "allowed",
    );

    try {
      const probe = await sandbox.commands.run(
        "/usr/local/bin/network-policy-probe.sh",
        { timeoutMs: 8_000 },
      );
      const result = probe.stdout.trim();
      audit(
        id,
        "network",
        "egress_probe",
        { target: "example.com", result },
        result === "EGRESS_BLOCKED" ? "blocked" : "allowed",
      );
    } catch (error) {
      audit(
        id,
        "network",
        "egress_probe",
        { target: "example.com", error: String(error) },
        "error",
      );
    }

    return {
      id,
      status: "running" as const,
      gateway: { host, url: gatewayUrl(host), token: gatewayToken(id) },
      timeoutMs,
    };
  } catch (error) {
    if (sandbox) await sandbox.kill().catch(() => undefined);
    db.query("UPDATE instances SET status = 'error' WHERE id = ?").run(id);
    audit(id, "lifecycle", "create_failed", { error: String(error) }, "error");
    throw new ApiError(502, "Sandbox creation failed", { instanceId: id });
  }
}

export async function getInstanceStatus(id: string) {
  const instance = getInstance(id);
  if (!instance.sandbox_id || !instance.gateway_host) {
    return {
      id: instance.id,
      status: instance.status,
      createdAt: instance.created_at,
    };
  }
  try {
    const sandbox = await Sandbox.connect(instance.sandbox_id);
    const running = await sandbox.isRunning();
    return {
      id: instance.id,
      status: running ? "running" : "stopped",
      gatewayHealthy: running ? await gatewayHealth(instance) : false,
      createdAt: instance.created_at,
    };
  } catch (error) {
    audit(
      instance.id,
      "lifecycle",
      "health_check",
      { error: String(error) },
      "error",
    );
    return { id: instance.id, status: "unavailable", gatewayHealthy: false };
  }
}

export async function deleteInstance(id: string) {
  const instance = getInstance(id);
  if (instance.sandbox_id) {
    try {
      await (await Sandbox.connect(instance.sandbox_id)).kill();
    } catch (error) {
      audit(
        instance.id,
        "lifecycle",
        "delete_failed",
        { error: String(error) },
        "error",
      );
      throw new ApiError(502, "E2B sandbox teardown failed");
    }
  }
  audit(instance.id, "lifecycle", "deleted", {}, "allowed");
  db.query("DELETE FROM instances WHERE id = ?").run(instance.id);
  return { id: instance.id, status: "deleted" as const };
}
