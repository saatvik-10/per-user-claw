#!/usr/bin/env bun
import { cac } from "cac";
import { runChat } from "./commands/chat";
import { runDestroy } from "./commands/destroy";
import { formatHelp, printHelp } from "./commands/help";
import { runInit } from "./commands/init";
import { runInstall } from "./commands/install";
import { runShell } from "./commands/shell";
import { runStatus } from "./commands/status";

const cli = cac("agentropic");

cli
  .command("init", "Create a new OpenClaw instance and save it to local config")
  .option("-y, --yes", "Skip confirmation when an instance already exists")
  .action(async (options: { yes?: boolean }) => {
    process.exitCode = await runInit(options);
  });

cli
  .command("chat", "Open a chat REPL with your saved instance")
  .action(async () => {
    process.exitCode = await runChat();
  });

cli
  .command("status", "Show the status of your saved instance")
  .action(async () => {
    process.exitCode = await runStatus();
  });

cli
  .command("destroy", "Destroy your saved instance after confirmation")
  .option("-y, --yes", "Skip confirmation prompt")
  .action(async (options: { yes?: boolean }) => {
    process.exitCode = await runDestroy(options);
  });

cli
  .command("install <package>", "Install a package in your sandbox as root")
  .action(async (pkg: string) => {
    process.exitCode = await runInstall(pkg);
  });

cli
  .command("shell", "Start an interactive session (init/chat/status/destroy/install in one process)")
  .action(async () => {
    await runShell();
  });

cli.command("help", "Show all available commands").action(() => {
  printHelp();
});

cli.help(() => [{ body: formatHelp() }]);

async function main(): Promise<void> {
  if (process.argv.slice(2).length === 0) {
    printHelp();
    return;
  }

  try {
    cli.parse(process.argv, { run: false });
    await cli.runMatchedCommand();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`Error: ${message}`);
    console.error("Run `agentropic help` to see available commands.");
    process.exitCode = 1;
  }
}

await main();
