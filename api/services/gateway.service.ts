import { createHmac } from "node:crypto";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ApiError } from "../errors";
import type { InstanceRow, MessageRequest } from "../types";

export const gatewayPort = 18789;
const messageTimeoutMs = Number(process.env.MESSAGE_TIMEOUT_MS ?? 120_000);

export function gatewayToken(instanceId: string) {
  const secret = process.env.GATEWAY_TOKEN_SECRET;
  if (!secret || secret.length < 32) {
    throw new ApiError(
      503,
      "GATEWAY_TOKEN_SECRET must contain at least 32 characters",
    );
  }
  return createHmac("sha256", secret).update(instanceId).digest("base64url");
}

export function gatewayUrl(host: string) {
  return `https://${host}`;
}

export async function gatewayHealth(instance: InstanceRow) {
  if (!instance.gateway_host) return false;
  const response = await fetch(
    `${gatewayUrl(instance.gateway_host)}/v1/models`,
    {
      headers: { Authorization: `Bearer ${gatewayToken(instance.id)}` },
      signal: AbortSignal.timeout(5_000),
    },
  );
  return response.ok;
}

export async function sendMessage(
  instance: InstanceRow,
  input: MessageRequest,
) {
  if (!instance.gateway_host) throw new ApiError(404, "Instance not found");
  let response: Response;
  try {
    response = await fetch(
      `${gatewayUrl(instance.gateway_host)}/v1/chat/completions`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${gatewayToken(instance.id)}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "openclaw/default",
          user: `conv:${input.conversationId ?? "default"}`,
          messages: [{ role: "user", content: input.message }],
        }),
        signal: AbortSignal.timeout(messageTimeoutMs),
      },
    );
  } catch {
    throw new ApiError(502, "OpenClaw gateway is unavailable");
  }
  const result = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      response.status as ContentfulStatusCode,
      "OpenClaw gateway request failed",
      result,
    );
  return result;
}
