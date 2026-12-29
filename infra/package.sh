#!/usr/bin/env bash
# Tests and builds both parts into dist/ (nothing is uploaded):
#   dist/api.zip    backend: one bundled file; the AWS SDK comes with the Lambda runtime
#   dist/web.zip    frontend: the Next.js server, run by the Lambda Web Adapter
#   dist/static/    the hashed browser files, for S3
# Usage: bash infra/package.sh <release-id>
set -euo pipefail
cd "$(dirname "$0")/.."
RELEASE="${1:?usage: package.sh <release-id>}"
PYTHON=$(python3 -c 'print(1)' >/dev/null 2>&1 && echo python3 || echo python)
rm -rf dist && mkdir dist

(cd backend && npm run typecheck && npm test && npm run build -- "--define:process.env.RELEASE=\"$RELEASE\"" && npm run smoke)
mkdir dist/api && cp backend/dist/index.mjs dist/api/
"$PYTHON" infra/zip.py dist/api.zip dist/api

# "api" mode: the pages talk to /api, and nothing of the local browser database is included.
rm -rf frontend/.next/standalone frontend/.next/static   # leaves a running `npm run dev` alone
(cd frontend && npm run lint && NEXT_PUBLIC_DATA_MODE=api API_PROXY_TARGET= npm run build)
SERVER=frontend/.next/standalone/frontend
rm -rf "$SERVER/node_modules/sharp" "$SERVER/node_modules/@img"   # image server parts for this computer's system; not used
cp -r frontend/public "$SERVER/public"
printf '#!/bin/bash\nexec node server.js\n' > "$SERVER/run.sh"
"$PYTHON" infra/zip.py dist/web.zip "$SERVER"
mkdir -p dist/static/_next && cp -r frontend/.next/static dist/static/_next/static
rm -rf dist/api
