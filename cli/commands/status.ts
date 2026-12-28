import { getInstanceStatus } from "../lib/api-client";
import { readConfig } from "../lib/config";

export async function runStatus(): Promise<number> {
  const config = await readConfig();
  const instanceId = config.instanceId;

  if (!instanceId) {
    console.error(
      "Error: No instance found in local config. Run `agentropic init` first.",
    );
    return 1;
  }

  try {
    const status = await getInstanceStatus(instanceId);
    const rows: Array<[string, string]> = [
      ["Instance ID", status.id],
      ["Status", status.status],
    ];
    if (typeof status.gatewayHealthy === "boolean") {
      rows.push(["Gateway healthy", status.gatewayHealthy ? "yes" : "no"]);
    }
    if (status.createdAt) {
      rows.push(["Created at", status.createdAt]);
    }

    const labelWidth = Math.max(...rows.map(([label]) => label.length)) + 2;
    console.log("Instance Status");
    console.log("---------------");
    for (const [label, value] of rows) {
      console.log(`${label.padEnd(labelWidth)}${value}`);
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: Failed to fetch instance status. ${message}`);
    return 1;
  }
}

export async function statusCommand(): Promise<void> {
  const code = await runStatus();
  if (code !== 0) process.exitCode = code;
}
