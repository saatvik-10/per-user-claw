const COMMANDS: ReadonlyArray<readonly [string, string]> = [
  ["init", "Create a new OpenClaw instance and save its ID to local config."],
  [
    "chat",
    "Start an interactive chat session with your saved OpenClaw instance.",
  ],
  ["status", "Show the current status of your saved OpenClaw instance."],
  [
    "destroy",
    "Permanently destroy your saved OpenClaw instance after confirmation.",
  ],
  [
    "install",
    "Install an apt package as root after your confirmation.",
  ],
  [
    "shell",
    "Start an interactive session with multiple commands in one process.",
  ],
  ["help", "List all available commands and what they do."],
];

export function formatHelp(): string {
  return COMMANDS.map(
    ([name, description]) => `${name.padEnd(10)}${description}`,
  ).join("\n");
}

export function printHelp(): void {
  console.log(formatHelp());
}
