#!/bin/sh
set -eu

: "${OPENROUTER_API_KEY:?OPENROUTER_API_KEY is required}"
: "${OPENCLAW_GATEWAY_TOKEN:?OPENCLAW_GATEWAY_TOKEN is required}"

openclaw onboard \
  --non-interactive --accept-risk --skip-health \
  --mode local \
  --auth-choice skip \
  --secret-input-mode ref \
  --gateway-auth token \
  --gateway-token-ref-env OPENCLAW_GATEWAY_TOKEN \
  --gateway-bind lan --gateway-port 18789 \
  --skip-channels --skip-skills --skip-hooks --skip-search --skip-ui \
  --no-install-daemon

openclaw config set models.providers.openrouter '{"baseUrl":"https://openrouter.ai/api/v1","apiKey":{"source":"env","provider":"default","id":"OPENROUTER_API_KEY"},"api":"openai-completions","models":[{"id":"nvidia/nemotron-3.5-super-vl:free","name":"Nemotron 3.5 Super VL (Free)","contextWindow":128000,"maxTokens":8192}]}'

if [ -n "${GROQ_API_KEY:-}" ]; then
  openclaw config set models.providers.groq '{"baseUrl":"https://api.groq.com/openai/v1","apiKey":{"source":"env","provider":"default","id":"GROQ_API_KEY"},"api":"openai-completions","models":[{"id":"openai/gpt-oss-120b","name":"GPT OSS 120B","contextWindow":131072,"maxTokens":8192}]}'
  openclaw models fallbacks add groq/openai/gpt-oss-120b
fi

openclaw models set openrouter/nvidia/nemotron-3.5-super-vl:free
openclaw config set gateway.http.endpoints.chatCompletions.enabled true
openclaw config set browser.enabled false
openclaw config set plugins.entries.browser.enabled false

exec openclaw gateway run --port 18789 --bind lan --auth token
