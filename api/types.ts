import type { z } from "zod";
import type { gateRequestSchema, messageRequestSchema } from "./validators";

export type InstanceStatus = "creating" | "running" | "error";

export type InstanceRow = {
  id: string;
  sandbox_id: string | null;
  gateway_host: string | null;
  created_at: string;
  status: InstanceStatus;
};

export type MessageRequest = z.infer<typeof messageRequestSchema>;
export type GateRequest = z.infer<typeof gateRequestSchema>;
export type GateDecision = "approved" | "denied" | "auto-passed" | "n-a";
