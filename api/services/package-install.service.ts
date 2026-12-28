import { Sandbox } from "e2b";
import { audit } from "../../audit";
import { ApiError } from "../errors";
import { BASELINE_ALLOW_OUT } from "../network";
import { evaluateGate } from "./gate.service";
import { getInstance } from "./instance.service";

export async function approveInstall(
  instanceId: string,
  pkg: string,
  approved: boolean,
) {
  const instance = getInstance(instanceId);
  const decision = evaluateGate(instanceId, "package_install", approved);
  if (decision !== "approved") {
    throw new ApiError(403, "Package install not approved");
  }
  if (!instance.sandbox_id) throw new ApiError(404, "Instance not found");

  const sandbox = await Sandbox.connect(instance.sandbox_id);
  const installAllowOut = [
    ...BASELINE_ALLOW_OUT,
    "deb.debian.org",
    "security.debian.org",
  ];

  try {
    await sandbox.updateNetwork({
      allowOut: installAllowOut,
      denyOut: ["0.0.0.0/0"],
    });
    await sandbox.commands.run("apt-get update", {
      user: "root",
      timeoutMs: 60_000,
    });
    const result = await sandbox.commands.run(`apt-get install -y -- ${pkg}`, {
      user: "root",
      timeoutMs: 120_000,
    });
    audit(
      instanceId,
      "network",
      "package_install",
      { package: pkg, stdout: result.stdout.slice(-2000) },
      "allowed",
    );
    return { package: pkg, status: "installed" as const };
  } catch (error) {
    audit(
      instanceId,
      "network",
      "package_install",
      { package: pkg, error: String(error) },
      "error",
    );
    throw new ApiError(502, "Package install failed", { package: pkg });
  } finally {
    await sandbox
      .updateNetwork({
        allowOut: BASELINE_ALLOW_OUT,
        denyOut: ["0.0.0.0/0"],
      })
      .catch(() => undefined);
  }
}
