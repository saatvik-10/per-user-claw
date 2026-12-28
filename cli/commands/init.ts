import { createInstance } from "../lib/api-client";
import { getConfigPath, readConfig, writeConfig } from "../lib/config";

const SPINNER_FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

function startSpinner(message: string): () => void {
  let stopped = false;
  if (!process.stdout.isTTY) {
    console.log(message);
    return () => {};
  }
  let frame = 0;
  process.stdout.write(`\r${SPINNER_FRAMES[frame]} ${message}`);
  const timer = setInterval(() => {
    frame = (frame + 1) % SPINNER_FRAMES.length;
    process.stdout.write(`\r${SPINNER_FRAMES[frame]} ${message}`);
  }, 80);
  return () => {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    process.stdout.write("\r\x1b[K");
  };
}

export interface InitOptions {
  yes?: boolean;
}

export type ConfirmPrompt = (message: string) => string | null | Promise<string | null>;

export async function runInit(
  options: InitOptions = {},
  ask?: ConfirmPrompt,
): Promise<number> {
  const config = await readConfig();

  if (config.instanceId && !options.yes) {
    console.log(
      `Warning: You already have a saved instance (${config.instanceId}).`,
    );
    console.log(
      "Your previous instance still exists and will continue running (and incur cost) unless destroyed.",
    );
    const answer = ask
      ? await ask("Create a new instance anyway? (y/n): ")
      : prompt("Create a new instance anyway? (y/n): ");
    const normalized = answer?.trim().toLowerCase();
    if (normalized !== "y" && normalized !== "yes") {
      console.log("Aborted. Existing instance configuration was not changed.");
      return 0;
    }
  }

  const stopSpinner = startSpinner(
    "Creating a new OpenClaw instance (this can take a minute)...",
  );
  try {
    const instance = await createInstance();
    stopSpinner();

    const createdAt = new Date().toISOString();
    await writeConfig({ instanceId: instance.id, createdAt });

    console.log("Instance created successfully.");
    console.log(`Instance ID: ${instance.id}`);
    console.log(`Status:      ${instance.status}`);
    console.log(`Saved to:    ${getConfigPath()}`);
    console.log("Run `agentropic chat` to start chatting.");
    return 0;
  } catch (error) {
    stopSpinner();
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: Failed to create instance. ${message}`);
    return 1;
  }
}

export async function initCommand(options: InitOptions = {}): Promise<void> {
  const code = await runInit(options);
  if (code !== 0) process.exitCode = code;
}
