import { createInterface } from "node:readline/promises";
import { runChat } from "./chat";
import { runDestroy } from "./destroy";
import { printHelp } from "./help";
import { runInit } from "./init";
import { runInstall } from "./install";
import { runStatus } from "./status";

function createLineReader(rl: ReturnType<typeof createInterface>) {
  const queue: string[] = [];
  const waiters: Array<(value: string | null) => void> = [];
  let closed = false;
  let interruptCount = 0;

  rl.on("line", (line: string) => {
    const waiter = waiters.shift();
    if (waiter) waiter(line);
    else queue.push(line);
  });

  rl.on("close", () => {
    closed = true;
    while (waiters.length > 0) waiters.shift()!(null);
  });

  // readline emits SIGINT on itself in TTYs; never let Ctrl+C kill the shell.
  rl.on("SIGINT", () => {
    interruptCount += 1;
    process.stdout.write("\n");
    const waiter = waiters.shift();
    if (waiter) waiter("");
  });

  return {
    next(): Promise<string | null> {
      if (queue.length > 0) return Promise.resolve(queue.shift()!);
      if (closed) return Promise.resolve(null);
      return new Promise((resolve) => waiters.push(resolve));
    },
    consumeInterrupt(): boolean {
      if (interruptCount === 0) return false;
      interruptCount = 0;
      return true;
    },
    close(): void {
      rl.close();
    },
  };
}

export async function runShell(): Promise<void> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const lines = createLineReader(rl);
  rl.setPrompt("agentropic> ");
  console.log('agentropic interactive shell — type "help" for commands, "exit" to quit.');

  const ask = async (message: string): Promise<string | null> => {
    process.stdout.write(message);
    return lines.next();
  };

  try {
    while (true) {
      process.stdout.write("agentropic> ");
      const raw = await lines.next();
      lines.consumeInterrupt();
      if (raw === null) break;
      const line = raw.trim();
      if (line === "") continue;
      const [cmd, ...rest] = line.split(/\s+/);

      if (cmd === "exit" || cmd === "quit") break;

      try {
        switch (cmd) {
          case "init":
            await runInit({}, ask);
            break;
          case "status":
            await runStatus();
            break;
          case "destroy":
            await runDestroy({}, ask);
            break;
          case "chat":
            await runChat({
              nextLine: lines.next,
              wasInterrupted: lines.consumeInterrupt,
            });
            break;
          case "install":
            if (rest.length !== 1) {
              console.log("Usage: install <package>");
              break;
            }
            await runInstall(rest[0], ask);
            break;
          case "help":
            printHelp();
            break;
          default:
            console.log(`Unknown command: "${cmd}". Type "help" for the list.`);
        }
      } catch (error) {
        console.error(
          `Error: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  } finally {
    lines.close();
  }

  console.log("Goodbye.");
}
