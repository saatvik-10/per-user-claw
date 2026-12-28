import { installPackage } from "../lib/api-client";
import { readConfig } from "../lib/config";
import type { ConfirmPrompt } from "./init";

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

export async function runInstall(
  pkg: string,
  ask?: ConfirmPrompt,
): Promise<number> {
  const config = await readConfig();
  const instanceId = config.instanceId;

  if (!instanceId) {
    console.error(
      "Error: No instance found in local config. Run `agentropic init` first.",
    );
    return 1;
  }

  if (!pkg || pkg.trim().length === 0) {
    console.error("Error: Please provide a package name to install.");
    return 1;
  }

  const promptText = `This will run "apt-get install ${pkg}" as root inside your sandbox, with temporary network access to Debian's package mirrors. Continue? (y/n)`;
  const answer = ask ? await ask(promptText) : prompt(promptText);
  if (answer?.trim().toLowerCase() !== "y") {
    console.log("Cancelled.");
    return 0;
  }

  const stopSpinner = startSpinner(`Installing package ${pkg}...`);
  try {
    const result = await installPackage(instanceId, pkg, true);
    stopSpinner();
    console.log(
      `Package ${result.package} installed (status: ${result.status}).`,
    );
    return 0;
  } catch (error) {
    stopSpinner();
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: Failed to install package. ${message}`);
    return 1;
  }
}

export async function installCommand(pkg: string): Promise<void> {
  const code = await runInstall(pkg);
  if (code !== 0) process.exitCode = code;
}
