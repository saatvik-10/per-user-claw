import { audit } from "../../audit";
import type { GateDecision } from "../types";

const approvalRequired = new Set([
  "payment",
  "email_send",
  "file_delete",
  "external_api_write",
  "package_install",
]);

export function evaluateGate(
  instanceId: string,
  actionType: string,
  explicitlyApproved = false,
): GateDecision {
  const decision: GateDecision = approvalRequired.has(actionType)
    ? explicitlyApproved
      ? "approved"
      : "denied"
    : ["read", "local_compute"].includes(actionType)
      ? "auto-passed"
      : "n-a";

  audit(
    instanceId,
    "gate",
    actionType,
    { decision, explicitlyApproved },
    decision === "denied" ? "blocked" : "allowed",
  );
  return decision;
}
