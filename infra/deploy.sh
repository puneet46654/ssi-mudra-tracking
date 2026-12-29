#!/usr/bin/env bash
# Publishes dist/ (made by package.sh) to the AWS resources made by setup-aws.sh.
# Usage: bash infra/deploy.sh <release-id>
set -euo pipefail
cd "$(dirname "$0")/.."
RELEASE="${1:?usage: deploy.sh <release-id>}"
source infra/settings.sh
test -f dist/api.zip && test -f dist/web.zip || { echo "Run infra/package.sh first." >&2; exit 1; }

# Hashed files never change. No --delete: open browsers may still ask for the previous build's files.
aws s3 sync dist/static/_next/static "s3://$BUCKET/_next/static" --cache-control "public, max-age=31536000, immutable" --no-progress

update_function() {   # <function> <zip>
  aws s3 cp "$2" "s3://$BUCKET/releases/$RELEASE/$(basename "$2")" --no-progress
  aws lambda update-function-code --function-name "$1" --s3-bucket "$BUCKET" --s3-key "releases/$RELEASE/$(basename "$2")" \
    --query '[FunctionName,CodeSha256,LastUpdateStatus]' --output text
  aws lambda wait function-updated --function-name "$1"
}
# Backend first: the new pages may call endpoints that only the new backend has.
update_function "$API_FUNCTION" dist/api.zip
update_function "$WEB_FUNCTION" dist/web.zip

DISTRIBUTION_ID=$(aws cloudfront list-distributions --query "DistributionList.Items[?Aliases.Items[0]=='$DOMAIN'].Id | [0]" --output text)
aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths "/*" --query 'Invalidation.[Id,Status]' --output text

sleep 15
curl -sf "https://$DOMAIN/api/health" | tee /dev/stderr | grep -q "\"release\":\"$RELEASE\".*\"status\":\"ACTIVE\""
echo; echo "Live: https://$DOMAIN"
