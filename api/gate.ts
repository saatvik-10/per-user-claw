import { audit } from "../audit";

const approvalRequired = new Set([
  "payment",
  "email_send",
  "file_delete",
  "external_api_write",
]);

export function evaluateGate(
  instanceId: string,
  actionType: string,
  explicitlyApproved = false,
) {
  const decision = approvalRequired.has(actionType)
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
