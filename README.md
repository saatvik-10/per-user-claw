# OpenClaw per-user sandbox API

This Bun + Hono API creates one E2B sandbox per instance. OpenClaw runs under Node.js 24.24.0 inside each E2B microVM; the API uses the E2B SDK for creation, status, and teardown. The template installs `openclaw@latest` once when built. OpenRouter's free model router is primary (`nvidia/nemotron-3.5-super-vl:free`); Groq is the fallback (`groq/openai/gpt-oss-120b`).

## Setup

1. Install Bun 1.3+.
2. Copy `.env.example` to `.env` and set the keys and a random `GATEWAY_TOKEN_SECRET`.
3. Install dependencies and build the E2B template:

   ```sh
   bun install
   bun run build:template
   ```

4. Start the API:

   ```sh
   bun run dev
   ```

The E2B project must have permission and billing available to build templates and create sandboxes. Set `E2B_TEMPLATE_ID` to the alias used when building if you change it.

## Code layout

- `api/routes/` maps HTTP paths to controllers.
- `api/controllers/` validates request input with Zod `safeParse` and shapes HTTP responses.
- `api/services/` owns instance lifecycle, Gateway calls, and approval decisions.
- `api/app.ts` composes Hono; `api/index.ts` starts the local server.
- `api/types.ts` exports request and domain types; `audit/` owns SQLite.
- `sandbox-template/` defines the Node/OpenClaw image and startup scripts.

## Environment

| Variable                   | Required     | Purpose                                                        |
| -------------------------- | ------------ | -------------------------------------------------------------- |
| `E2B_API_KEY`              | yes          | Build and manage E2B sandboxes                                 |
| `OPENROUTER_API_KEY`       | yes          | Primary model key, injected into each sandbox environment      |
| `GROQ_API_KEY`             | for fallback | Groq fallback key, injected into each sandbox environment      |
| `GATEWAY_TOKEN_SECRET`     | yes          | Backend HMAC secret used to derive per-instance Gateway tokens |
| `E2B_TEMPLATE_ID`          | no           | Template alias; defaults to `agentropic-openclaw-node24`       |
| `SANDBOX_TIMEOUT_MS`       | no           | Per-sandbox lifetime; defaults to 30 minutes                   |
| `MAX_CONCURRENT_INSTANCES` | no           | Global active instance cap; defaults to 2                      |
| `MESSAGE_TIMEOUT_MS`       | no           | Gateway response deadline; defaults to 120 seconds             |
| `AUDIT_DB_PATH`            | no           | SQLite file path; defaults to `./audit.sqlite`                 |
| `PORT`                     | no           | API port; defaults to 3000                                     |

## API

```sh
curl -X POST http://127.0.0.1:3000/instances
curl http://127.0.0.1:3000/instances/INSTANCE_ID
curl -X POST http://127.0.0.1:3000/instances/INSTANCE_ID/message \
  -H 'content-type: application/json' \
  -d '{"message":"Say hello","conversationId":"demo"}'
curl -X POST http://127.0.0.1:3000/instances/INSTANCE_ID/actions/simulate \
  -H 'content-type: application/json' \
  -d '{"actionType":"email_send"}'
curl http://127.0.0.1:3000/instances/INSTANCE_ID/audit
curl -X DELETE http://127.0.0.1:3000/instances/INSTANCE_ID
```

`POST /instances` returns the instance id, HTTPS gateway host, and its per-instance Gateway auth token. The audited simulation endpoint never executes an external action: sensitive types require an explicit `approved: true` value; `read` and `local_compute` auto-pass. Gate decisions are in `detail.decision` (`approved`, `denied`, `auto-passed`, or `n-a`) and map to the audit outcome enum.

## Isolation and spend limits

Each call to `POST /instances` makes a new E2B sandbox and a fresh OpenClaw config, workspace, and session store. The backend derives a unique gateway token from the instance UUID and a local HMAC secret. Only the two provider keys and that instance token are sent as sandbox environment values; OpenClaw stores SecretRefs in its config. Sandbox state is never retrieved into another instance. A SQLite transaction reserves a slot before E2B creation; E2B `timeoutMs` bounds lifetime, and `MAX_CONCURRENT_INSTANCES` bounds active sandboxes.

Egress is enforced by E2B's host network rules: only `openrouter.ai` and `api.groq.com` are allowed. The sandbox runs a one-shot request to `example.com`; the API writes whether E2B blocked it to the network audit stream. The companion `network-policy.sh` documents that policy boundary; guest iptables is not used because E2B's host rules are the enforcement point.

## Limitations

- This is a local API demo with no user authentication or tenant identity. Keep it bound to localhost; before exposing it, add authentication and ownership checks around every instance route.
- Browser automation is disabled. No nested Docker, messaging channel, connected action tools, or UI are included.
- Egress host rules apply to HTTP(S) host inspection (ports 80/443); arbitrary non-HTTP protocols are not domain-filtered. E2B also permits its configured DNS server so allowed hostnames can resolve.
- The E2B sandbox host and Gateway token are returned to the API caller. Treat both as sensitive.
- A real two-instance run, provider response, E2B dashboard teardown, and network probe require valid E2B/provider credentials; they cannot be demonstrated from source alone.
