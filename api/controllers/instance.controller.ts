import type { Context } from "hono";
import type { ZodType } from "zod";
import { getAudit } from "../../audit";
import { ApiError } from "../errors";
import { evaluateGate } from "../services/gate.service";
import {
  createInstance,
  deleteInstance,
  getInstance,
  getInstanceStatus,
} from "../services/instance.service";
import { sendMessage } from "../services/gateway.service";
import { approveInstall } from "../services/package-install.service";
import {
  gateRequestSchema,
  instanceIdSchema,
  messageRequestSchema,
  packageInstallRequestSchema,
} from "../validators";

function instanceId(c: Context) {
  const parsed = instanceIdSchema.safeParse(c.req.param("id"));
  if (!parsed.success) throw new ApiError(400, "Invalid instance id");
  return parsed.data;
}

async function parseJson<T>(c: Context, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ApiError(400, "Expected a JSON body");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success)
    throw new ApiError(400, "Invalid request body", parsed.error.issues);
  return parsed.data;
}

export const create = async (c: Context) => c.json(await createInstance(), 201);

export const status = async (c: Context) =>
  c.json(await getInstanceStatus(instanceId(c)));

export const message = async (c: Context) => {
  const id = instanceId(c);
  const input = await parseJson(c, messageRequestSchema);
  return c.json(await sendMessage(getInstance(id), input));
};

export const simulateAction = async (c: Context) => {
  const id = instanceId(c);
  getInstance(id);
  const input = await parseJson(c, gateRequestSchema);
  const decision = evaluateGate(id, input.actionType, input.approved === true);
  return c.json({ simulated: true, actionType: input.actionType, decision });
};

export const installPackage = async (c: Context) => {
  const id = instanceId(c);
  const input = await parseJson(c, packageInstallRequestSchema);
  return c.json(await approveInstall(id, input.package, input.approved));
};

export const auditLog = (c: Context) => {
  const instance = getInstance(instanceId(c));
  return c.json({ instanceId: instance.id, events: getAudit(instance.id) });
};

export const remove = async (c: Context) =>
  c.json(await deleteInstance(instanceId(c)));
