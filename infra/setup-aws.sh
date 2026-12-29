#!/usr/bin/env bash
# Creates the AWS resources once; safe to run again, finished parts are skipped. Same layout as ssi-events.
#
#   browser ─► CloudFront ($DOMAIN)
#               ├─ /api/*           ─► Lambda ssi-mudra-api (backend/) ─► DynamoDB ssi-mudra-tracking
#               ├─ /_next/static/*  ─► S3 (private, CloudFront only)
#               └─ everything else  ─► Lambda ssi-mudra-web (frontend/, Lambda Web Adapter)
#
# Lambda and DynamoDB on-demand are billed per request; nothing runs in between.
set -euo pipefail
cd "$(dirname "$0")"
source ./settings.sh
ADAPTER_LAYER=arn:aws:lambda:$REGION:753240598075:layer:LambdaAdapterLayerX86:30   # Lambda Web Adapter, as in ssi-events
RUNTIME=nodejs24.x
TMP=$(mktemp -d ./.tmp-XXXXXX); trap 'rm -rf "$TMP"' EXIT
log() { printf '\n== %s\n' "$*"; }
fill() { sed -e "s#__REGION__#$REGION#g; s#__ACCOUNT__#$ACCOUNT#g; s#__TABLE__#$TABLE#g; s#__DOMAIN__#$DOMAIN#g; s#__BUCKET__#$BUCKET#g" "$1"; }

ensure_role() {
  aws iam get-role --role-name "$1" >/dev/null 2>&1 && return
  aws iam create-role --role-name "$1" --assume-role-policy-document file://lambda-trust.json --tags Key=Project,Value=ssi-mudra-tracking >/dev/null
  aws iam attach-role-policy --role-name "$1" --policy-arn arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole
  sleep 10   # until Lambda may use the new role
}
ensure_url() {   # public function URL; CloudFront is the intended way in
  aws lambda get-function-url-config --function-name "$1" --query FunctionUrl --output text 2>/dev/null \
    || aws lambda create-function-url-config --function-name "$1" --auth-type NONE --query FunctionUrl --output text
}
allow_url() {
  aws lambda add-permission --function-name "$1" --statement-id public-url --action lambda:InvokeFunctionUrl \
    --principal '*' --function-url-auth-type NONE >/dev/null 2>&1 || true
  aws lambda add-permission --function-name "$1" --statement-id public-url-invoke --action lambda:InvokeFunction \
    --principal '*' --invoked-via-function-url >/dev/null 2>&1 || true
}
host() { sed -E 's#https://([^/]+)/?#\1#'; }
logs() {
  aws logs create-log-group --log-group-name "/aws/lambda/$1" 2>/dev/null || true
  aws logs put-retention-policy --log-group-name "/aws/lambda/$1" --retention-in-days 30
}

log "DynamoDB table $TABLE (on demand, 35 days of backups, deletion protection)"
if ! aws dynamodb describe-table --table-name "$TABLE" >/dev/null 2>&1; then
  aws dynamodb create-table --cli-input-json file://dynamodb-table.json --query TableDescription.TableArn --output text
  aws dynamodb wait table-exists --table-name "$TABLE"
fi
[ "$(aws dynamodb describe-time-to-live --table-name "$TABLE" --query TimeToLiveDescription.TimeToLiveStatus --output text)" = ENABLED ] \
  || aws dynamodb update-time-to-live --table-name "$TABLE" --time-to-live-specification Enabled=true,AttributeName=ttl >/dev/null
aws dynamodb update-continuous-backups --table-name "$TABLE" \
  --point-in-time-recovery-specification PointInTimeRecoveryEnabled=true,RecoveryPeriodInDays=35 >/dev/null

log "S3 bucket $BUCKET (private)"
aws s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1 \
  || aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration LocationConstraint="$REGION" >/dev/null
aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
aws s3api put-bucket-lifecycle-configuration --bucket "$BUCKET" --lifecycle-configuration file://bucket-lifecycle.json

log "Session secret in SSM Parameter Store"
aws ssm get-parameter --name /ssi-mudra/SESSION_SECRET >/dev/null 2>&1 \
  || aws ssm put-parameter --name /ssi-mudra/SESSION_SECRET --type SecureString --value "$(openssl rand -hex 32)" >/dev/null

log "Backend function $API_FUNCTION"
ensure_role "$API_FUNCTION"
fill api-role-policy.json > "$TMP/policy.json"
aws iam put-role-policy --role-name "$API_FUNCTION" --policy-name table --policy-document "file://$TMP/policy.json"
if ! aws lambda get-function --function-name "$API_FUNCTION" >/dev/null 2>&1; then
  mkdir "$TMP/api"; echo "export const handler = async () => ({ statusCode: 503, body: 'Being set up.' });" > "$TMP/api/index.mjs"
  "$PYTHON" zip.py "$TMP/api.zip" "$TMP/api"
  aws lambda create-function --function-name "$API_FUNCTION" --runtime $RUNTIME --architectures arm64 \
    --role "arn:aws:iam::$ACCOUNT:role/$API_FUNCTION" --handler index.handler --memory-size 512 --timeout 25 \
    --zip-file "fileb://$TMP/api.zip" --tags Project=ssi-mudra-tracking --query FunctionArn --output text
  aws lambda wait function-active-v2 --function-name "$API_FUNCTION"
fi
# Written to a file, so the secret is never on a command line.
aws ssm get-parameter --name /ssi-mudra/SESSION_SECRET --with-decryption --query Parameter.Value --output text \
  | TABLE=$TABLE DOMAIN=$DOMAIN "$PYTHON" -c 'import json,os,sys; print(json.dumps({"Variables": {"SESSION_SECRET": sys.stdin.read().strip(), "TABLE_NAME": os.environ["TABLE"], "ALLOWED_ORIGINS": "https://" + os.environ["DOMAIN"], "NODE_OPTIONS": "--enable-source-maps"}}))' > "$TMP/env.json"
aws lambda update-function-configuration --function-name "$API_FUNCTION" --environment "file://$TMP/env.json" --query LastUpdateStatus --output text
aws lambda wait function-updated --function-name "$API_FUNCTION"
logs "$API_FUNCTION"; API_HOST=$(ensure_url "$API_FUNCTION" | host); allow_url "$API_FUNCTION"

log "Frontend function $WEB_FUNCTION (no access to any data)"
ensure_role "$WEB_FUNCTION"
if ! aws lambda get-function --function-name "$WEB_FUNCTION" >/dev/null 2>&1; then
  mkdir "$TMP/web"; printf '#!/bin/bash\nexec node server.js\n' > "$TMP/web/run.sh"
  echo "require('http').createServer((q, s) => { s.writeHead(503); s.end('Being set up.'); }).listen(process.env.PORT, '127.0.0.1');" > "$TMP/web/server.js"
  "$PYTHON" zip.py "$TMP/web.zip" "$TMP/web"
  aws lambda create-function --function-name "$WEB_FUNCTION" --runtime $RUNTIME --architectures x86_64 \
    --role "arn:aws:iam::$ACCOUNT:role/$WEB_FUNCTION" --handler run.sh --memory-size 1024 --timeout 30 --layers "$ADAPTER_LAYER" \
    --zip-file "fileb://$TMP/web.zip" --tags Project=ssi-mudra-tracking --query FunctionArn --output text \
    --environment 'Variables={AWS_LAMBDA_EXEC_WRAPPER=/opt/bootstrap,PORT=8080,HOSTNAME=127.0.0.1,NODE_ENV=production,AWS_LWA_READINESS_CHECK_PATH=/login,NEXT_TELEMETRY_DISABLED=1}'
  aws lambda wait function-active-v2 --function-name "$WEB_FUNCTION"
fi
logs "$WEB_FUNCTION"; WEB_HOST=$(ensure_url "$WEB_FUNCTION" | host); allow_url "$WEB_FUNCTION"

log "Certificate for $DOMAIN (us-east-1, checked through DNS)"
CERT_ARN=$(aws acm list-certificates --region us-east-1 --query "CertificateSummaryList[?DomainName=='$DOMAIN'].CertificateArn | [0]" --output text)
if [ "$CERT_ARN" = None ]; then
  CERT_ARN=$(aws acm request-certificate --region us-east-1 --domain-name "$DOMAIN" --validation-method DNS --query CertificateArn --output text)
  sleep 10
fi
read -r NAME VALUE < <(aws acm describe-certificate --region us-east-1 --certificate-arn "$CERT_ARN" \
  --query 'Certificate.DomainValidationOptions[0].ResourceRecord.[Name,Value]' --output text)
aws route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" --change-batch "{\"Changes\":[{\"Action\":\"UPSERT\",
  \"ResourceRecordSet\":{\"Name\":\"$NAME\",\"Type\":\"CNAME\",\"TTL\":300,\"ResourceRecords\":[{\"Value\":\"$VALUE\"}]}}]}" >/dev/null
aws acm wait certificate-validated --region us-east-1 --certificate-arn "$CERT_ARN"

log "CloudFront"
POLICY_ID=$(aws cloudfront list-cache-policies --type custom --query "CachePolicyList.Items[?CachePolicy.CachePolicyConfig.Name=='ssi-mudra-next'].CachePolicy.Id | [0]" --output text)
[ "$POLICY_ID" != None ] || POLICY_ID=$(aws cloudfront create-cache-policy --cache-policy-config file://cache-policy.json --query CachePolicy.Id --output text)
OAC_ID=$(aws cloudfront list-origin-access-controls --query "OriginAccessControlList.Items[?Name=='ssi-mudra-s3'].Id | [0]" --output text)
[ "$OAC_ID" != None ] || OAC_ID=$(aws cloudfront create-origin-access-control --origin-access-control-config \
  Name=ssi-mudra-s3,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3 --query OriginAccessControl.Id --output text)
DIST_ID=$(aws cloudfront list-distributions --query "DistributionList.Items[?Aliases.Items[0]=='$DOMAIN'].Id | [0]" --output text)
if [ "$DIST_ID" = None ]; then
  fill dist-config.json | sed -e "s#__FN_HOST__#$WEB_HOST#; s#__API_HOST__#$API_HOST#; s#__OAC_ID__#$OAC_ID#; s#__CERT_ARN__#$CERT_ARN#; s#__POLICY_ID__#$POLICY_ID#g; s#__REF__#ssi-mudra-$(date +%s)#" > "$TMP/dist.json"
  DIST_ID=$(aws cloudfront create-distribution --distribution-config "file://$TMP/dist.json" --query Distribution.Id --output text)
fi
DIST_DOMAIN=$(aws cloudfront get-distribution --id "$DIST_ID" --query Distribution.DomainName --output text)
aws s3api put-bucket-policy --bucket "$BUCKET" --policy "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Sid\":\"CloudFrontRead\",
  \"Effect\":\"Allow\",\"Principal\":{\"Service\":\"cloudfront.amazonaws.com\"},\"Action\":\"s3:GetObject\",
  \"Resource\":\"arn:aws:s3:::$BUCKET/_next/static/*\",
  \"Condition\":{\"StringEquals\":{\"AWS:SourceArn\":\"arn:aws:cloudfront::$ACCOUNT:distribution/$DIST_ID\"}}}]}"

log "DNS $DOMAIN"
for type in A AAAA; do
  aws route53 change-resource-record-sets --hosted-zone-id "$ZONE_ID" --change-batch "{\"Changes\":[{\"Action\":\"UPSERT\",
    \"ResourceRecordSet\":{\"Name\":\"$DOMAIN\",\"Type\":\"$type\",\"AliasTarget\":{\"HostedZoneId\":\"Z2FDTNDATAQYW2\",
    \"DNSName\":\"$DIST_DOMAIN\",\"EvaluateTargetHealth\":false}}}]}" --query ChangeInfo.Id --output text
done
log "Done. Next: bash infra/package.sh <release>, bash infra/deploy.sh <release>, then the first administrator (see infra/README.md)."
