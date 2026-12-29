# Settings for every script in this folder. Fill in the three empty ones before the first run.
ACCOUNT=      # AWS account number (12 digits)
DOMAIN=       # web address of the application, for example mudra.example.com
ZONE_ID=      # Route 53 hosted zone that holds that address
REGION=ap-south-1

TABLE=ssi-mudra-tracking
API_FUNCTION=ssi-mudra-api
WEB_FUNCTION=ssi-mudra-web
BUCKET=ssi-mudra-site-$ACCOUNT

for name in ACCOUNT DOMAIN ZONE_ID; do
  [ -n "${!name}" ] || { echo "Set $name in infra/settings.sh first." >&2; exit 1; }
done
export AWS_DEFAULT_REGION=$REGION
export MSYS_NO_PATHCONV=1                  # Git Bash on Windows: keep /ssi-mudra/... literal
aws() { command aws "$@" | tr -d "\r"; }   # the Windows AWS CLI ends lines with CRLF
PYTHON=$(python3 -c 'print(1)' >/dev/null 2>&1 && echo python3 || echo python)

# Never touch another account by accident.
if [ "$(aws sts get-caller-identity --query Account --output text)" != "$ACCOUNT" ]; then
  echo "The AWS CLI is signed in to a different account than ACCOUNT in infra/settings.sh." >&2; exit 1
fi
