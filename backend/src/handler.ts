import { handle } from './app';
import { configure } from './config';
import { DynamoStore } from './db/dynamo-store';
import { useStore } from './db/store';

/** AWS Lambda entry point: DynamoDB and the settings from the function's environment. */
configure({
  sessionSecret: process.env.SESSION_SECRET ?? '',
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? '').split(',').map((origin) => origin.trim()).filter(Boolean),
  release: process.env.RELEASE ?? 'unknown',
});
useStore(new DynamoStore(process.env.TABLE_NAME || 'ssi-mudra-tracking'));

export const handler = handle;
