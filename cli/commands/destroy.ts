import { destroyInstance } from "../lib/api-client";
import { clearInstanceId, readConfig } from "../lib/config";
import type { ConfirmPrompt } from "./init";

export interface DestroyOptions {
  yes?: boolean;
}

export async function runDestroy(
  options: DestroyOptions = {},
  ask?: ConfirmPrompt,
): Promise<number> {
  const config = await readConfig();
  const instanceId = config.instanceId;

  if (!instanceId) {
    console.error(
      "Error: No instance found in local config. Nothing to destroy.",
    );
    return 1;
  }

  if (!options.yes) {
    const promptText = `Destroy instance ${instanceId}? This is irreversible and cannot be undone. (y/n): `;
    const answer = ask ? await ask(promptText) : prompt(promptText);
    const normalized = answer?.trim().toLowerCase();
    if (normalized !== "y" && normalized !== "yes") {
      console.log("Aborted. Instance was not destroyed.");
      return 0;
    }
  }

  console.log(`Destroying instance ${instanceId}...`);
  try {
    const result = await destroyInstance(instanceId);
    await clearInstanceId();
    console.log(`Instance ${result.id} destroyed (status: ${result.status}).`);
    console.log("Removed instance ID from local config.");
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: Failed to destroy instance. ${message}`);
    console.error("Local config was left unchanged.");
    return 1;
  }
}

export async function destroyCommand(
  options: DestroyOptions = {},
): Promise<void> {
  const code = await runDestroy(options);
  if (code !== 0) process.exitCode = code;
}
