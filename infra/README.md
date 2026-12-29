# AWS

**Nothing here has been run yet.** The scripts follow the ones of `ssi-events`, which run in production, but no AWS
resource for this application exists and the scripts have only been checked for syntax.

You need: the AWS CLI signed in as an administrator of the account, Node 24, Python 3, Git Bash or Linux.

1. Fill in `settings.sh`: account number, web address and its Route 53 zone. The scripts stop if the CLI is signed in to another account.
2. `bash infra/setup-aws.sh`: creates the table, functions, bucket, certificate, CloudFront and DNS. Safe to run again.
3. `bash infra/package.sh 1.0.0`: tests and builds everything into `dist/`. Uploads nothing.
4. `bash infra/deploy.sh 1.0.0`: publishes `dist/` and checks `/api/health`.
5. The lists and the first administrator: `cd backend && npx tsx scripts/setup-table.ts --username <id> --name "<full name>"`.
   The password is shown once. The same command with `--reset` makes a new one.

Before the first real use, try one instrument through all 16 steps on the new address: the all-or-nothing writes have been
tested against an emulator only, not against the real DynamoDB.
