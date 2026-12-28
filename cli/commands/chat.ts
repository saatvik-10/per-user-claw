import { sendMessage, type SendMessageResponse } from "../lib/api-client";
import { readConfig } from "../lib/config";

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

async function* readStdinLines(signal: AbortSignal): AsyncGenerator<string> {
  const reader = Bun.stdin.stream().getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  try {
    while (true) {
      const newlineIndex = buffer.indexOf("\n");
      if (newlineIndex !== -1) {
        const line = buffer.slice(0, newlineIndex).replace(/\r$/, "");
        buffer = buffer.slice(newlineIndex + 1);
        yield line;
        continue;
      }

      const { done, value } = await Promise.race([
        reader.read(),
        new Promise<{ done: true; value: undefined }>((resolve) => {
          signal.addEventListener(
            "abort",
            () => resolve({ done: true, value: undefined }),
            { once: true },
          );
        }),
      ]);
      if (done) {
        buffer += decoder.decode();
        if (buffer.length > 0) {
          yield buffer.replace(/\r$/, "");
        }
        return;
      }
      buffer += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function extractReply(response: SendMessageResponse): string {
  const choice = response.choices?.[0];
  const content = choice?.message?.content ?? choice?.text;
  if (typeof content === "string" && content.length > 0) {
    return content;
  }
  return JSON.stringify(response, null, 2);
}

export interface ChatInput {
  nextLine?: () => Promise<string | null>;
  wasInterrupted?: () => boolean;
}

export async function runChat(input: ChatInput = {}): Promise<number> {
  const config = await readConfig();
  const instanceId = config.instanceId;

  if (!instanceId) {
    console.error(
      "Error: No instance found in local config. Run `agentropic init` first.",
    );
    return 1;
  }

  console.log(`Chatting with instance ${instanceId}.`);
  console.log('Type "exit" (or press Ctrl+C / Ctrl+D) to quit.');

  let activeStop: (() => void) | undefined;
  let interrupted = false;
  let signalInterrupt!: () => void;
  const interruptPromise = new Promise<void>((resolve) => {
    signalInterrupt = resolve;
  });
  const abortReader = new AbortController();
  const onSigint = () => {
    interrupted = true;
    activeStop?.();
    signalInterrupt();
    abortReader.abort();
  };
  process.on("SIGINT", onSigint);

  const isInteractive = Boolean(process.stdin.isTTY);
  const lines = input.nextLine
    ? undefined
    : readStdinLines(abortReader.signal);

  try {
    while (true) {
      if (isInteractive) {
        process.stdout.write("\nYou > ");
      }

      const next = lines
        ? lines.next().then((r) => (r.done ? null : r.value))
        : input.nextLine!();
      const line = await Promise.race([next, interruptPromise.then(() => null)]);

      if (
        interrupted ||
        input.wasInterrupted?.() ||
        line === null ||
        line === undefined
      ) {
        break;
      }
      if (line.trim().toLowerCase() === "exit") break;
      if (line.trim().length === 0) continue;

      if (!isInteractive) {
        console.log(`You > ${line}`);
      }

      const stopSpinner = startSpinner("OpenClaw is thinking...");
      activeStop = stopSpinner;
      try {
        const response = await sendMessage(instanceId, line);
        stopSpinner();
        console.log(`OpenClaw > ${extractReply(response)}`);
      } catch (error) {
        stopSpinner();
        const message = error instanceof Error ? error.message : String(error);
        console.error(`Error: Could not send message. ${message}`);
      } finally {
        activeStop = undefined;
      }
    }
  } finally {
    abortReader.abort();
    if (lines) await lines.return(undefined);
    activeStop?.();
    process.off("SIGINT", onSigint);
  }

  console.log("Goodbye!");
  return 0;
}

export async function chatCommand(): Promise<void> {
  const code = await runChat();
  if (code !== 0) process.exitCode = code;
}
