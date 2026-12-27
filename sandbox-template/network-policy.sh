#!/bin/sh
# Egress is enforced by E2B outside the microVM. This probe is audited by the API.
set -eu

if node -e 'fetch("https://example.com/", { signal: AbortSignal.timeout(4000) }).then(() => process.exit(0)).catch(() => process.exit(1))' >/dev/null 2>&1; then
  echo EGRESS_ALLOWED
else
  echo EGRESS_BLOCKED
fi
