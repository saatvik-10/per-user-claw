#!/bin/sh
set -eu

: "${OPENROUTER_API_KEY:?OPENROUTER_API_KEY is required}"
: "${OPENCLAW_GATEWAY_TOKEN:?OPENCLAW_GATEWAY_TOKEN is required}"

openclaw onboard \
  --non-interactive --accept-risk --skip-health \
  --mode local \
  --auth-choice openrouter-api-key \
  --secret-input-mode ref \
  --gateway-auth token \
  --gateway-token-ref-env OPENCLAW_GATEWAY_TOKEN \
  --gateway-bind auto --gateway-port 18789 \
  --skip-channels --skip-skills --skip-hooks --skip-search --skip-ui \
  --no-install-daemon

openclaw models set nvidia/nemotron-3.5-super-vl:free
openclaw models fallbacks add groq/openai/gpt-oss-120b
openclaw config set browser.enabled false
openclaw config set plugins.entries.browser.enabled false

exec openclaw gateway run --port 18789 --bind auto --auth token
