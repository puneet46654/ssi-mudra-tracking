/**
 * Prepares a new DynamoDB table: the starter lists, and the first administrator (or a new password
 * for one). Run by someone with AWS credentials:
 *
 *   TABLE_NAME=ssi-mudra-tracking npx tsx scripts/setup-table.ts --username <id> --name "<full name>"
 *   TABLE_NAME=ssi-mudra-tracking npx tsx scripts/setup-table.ts --username <id> --reset
 *
 * The password is generated, printed once, and stored only as a scrypt hash.
 */
import { parseArgs } from 'node:util';
import { nowIso } from '../src/config';
import { DynamoStore } from '../src/db/dynamo-store';
import { db, useStore } from '../src/db/store';
import { hashPassword, newPassword } from '../src/lib/passwords';
import { addStarterLists } from '../src/lib/starter-lists';
import { getUser, userItem, type User } from '../src/lib/users';

const { values } = parseArgs({ options: { username: { type: 'string' }, name: { type: 'string' }, reset: { type: 'boolean', default: false } } });
const username = values.username?.trim().toLowerCase() ?? '';
if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(username)) throw new Error('--username: 3-40 characters, a-z 0-9 . _ -');
useStore(new DynamoStore(process.env.TABLE_NAME || 'ssi-mudra-tracking'));

const existing = await getUser(username);
if (existing && !values.reset) throw new Error(`"${username}" already exists. Pass --reset to set a new password.`);
const password = newPassword();
const now = nowIso();
const user: User = {
  ...(existing ?? { username, name: values.name?.trim() || username, role: 'admin', department: 'Production', steps: [], createdAt: now }),
  isActive: true, updatedAt: now, ...await hashPassword(password),
};
await db.write({ put: userItem(user), if: { exists: !!existing } });
console.log((await addStarterLists()) ? 'Lists added.' : 'Lists already present.');
console.log(`${existing ? 'Password reset' : 'Administrator created'}: ${username}`);
console.log(`Password (shown once, store it in a password manager): ${password}`);
