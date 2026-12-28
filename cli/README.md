# Agentropic CLI

A terminal client for the Agentropic OpenClaw API, built with Bun and TypeScript. It creates OpenClaw instances, chats with them in an interactive REPL, checks their status, and destroys them.

## Requirements

- [Bun](https://bun.sh) 1.3 or newer (Bun only — Node.js is not used)
- A running Agentropic API backend (default: `http://localhost:3000`)

## Installation

Install the CLI's dependencies (the CLI keeps its own `package.json` inside `cli/`):

```sh
cd cli
bun install
```

Optionally link the `agentropic` binary so you can run it from anywhere instead of `bun cli/index.ts`:

```sh
cd cli
bun link
```

## Running

From the repository root (no `bun link` needed):

```sh
bun cli/index.ts <command>
```

Or, after `bun link`, run `agentropic <command>` directly.

Running `agentropic` with no arguments prints the command list.

## Environment variables

| Variable                 | Default                     | Purpose                                                           |
| ------------------------ | --------------------------- | ----------------------------------------------------------------- |
| `AGENTROPIC_API_URL`     | `http://localhost:3000`     | Base URL of the Agentropic backend API                            |
| `AGENTROPIC_API_KEY`     | unset                       | Sent as `Authorization: Bearer <key>` on every API request if set |
| `AGENTROPIC_CONFIG_PATH` | `~/.agentropic/config.json` | Override path to the local config file (useful for testing)       |

A template is provided at `cli/.env.example`. Bun automatically loads `.env` from the directory you run the command in, so copy it to `.env` in that directory if you want file-based env config (do not commit a real `.env`).

## Local config file

Instance state is stored in `~/.agentropic/config.json` (created automatically on first `init`):

```json
{
  "instanceId": "00000000-0000-0000-0000-000000000000",
  "createdAt": "2026-12-28T12:00:00.000Z"
}
```

## Commands

### `agentropic init`

Creates a new OpenClaw instance (`POST /instances`) and saves `{ instanceId, createdAt }` to `~/.agentropic/config.json`.

- If a config file with an `instanceId` already exists, it warns you that your previous instance still exists and asks for `y/n` confirmation before creating a new one.
- On failure, it prints the API error, writes nothing to the config file, and exits with a non-zero exit code.
- Flags: `-y, --yes` skips the overwrite confirmation prompt.

```sh
bun cli/index.ts init
```

### `agentropic chat`

Opens an interactive chat REPL with the saved instance.

- Reads `instanceId` from `~/.agentropic/config.json`. If none is saved, it tells you to run `agentropic init` first and exits without creating one.
- Each line you enter is sent to `POST /instances/:id/message` and OpenClaw's reply is printed.
- A spinner (`OpenClaw is thinking...`) shows while waiting for a reply; in non-TTY/piped output a plain status line is printed instead.
- Blank lines are ignored. Type `exit`, press Ctrl+C, or press Ctrl+D (EOF) to quit.
- Failed requests print an error and return you to the prompt so the session stays open.

```sh
bun cli/index.ts chat
```

### `agentropic status`

Reads `instanceId` from config, calls `GET /instances/:id`, and prints a readable summary (instance ID, status, gateway health, creation time) rather than raw JSON.

```sh
bun cli/index.ts status
```

### `agentropic destroy`

Asks for an irreversible `y/n` confirmation, calls `DELETE /instances/:id`, and on success clears `instanceId` from `~/.agentropic/config.json`.

- Declining confirmation (or pressing Enter) aborts without making any API calls or changing local config.
- If the API call fails, the error is printed, the local `instanceId` is left unchanged, and the process exits with a non-zero code.
- Flags: `-y, --yes` skips the confirmation prompt (useful for scripts).

```sh
bun cli/index.ts destroy
```

### `agentropic help`

Prints all five commands (`init`, `chat`, `status`, `destroy`, `help`) with a one-line description of each.

All of the following print the exact same help text:

```sh
bun cli/index.ts
bun cli/index.ts help
bun cli/index.ts --help
bun cli/index.ts <command> --help
```

## Testing

Run the test suite with Bun's built-in test runner (no live server required — `fetch` is mocked):

```sh
bun test cli
```
