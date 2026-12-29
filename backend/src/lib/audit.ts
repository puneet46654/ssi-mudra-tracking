import { nowIso } from '../config';
import { keys, lists } from '../db/keys';
import { db, type Write } from '../db/store';
import { dayOf } from './dates';
import { newId } from './ids';
import type { User } from './users';

export type Action =
  | 'Arrived' | 'Completed' | 'Defective' | 'Defect closed' | 'Corrected'
  | 'Code added' | 'Code removed' | 'Order created' | 'Order changed' | 'Order deleted'
  | 'Employee added' | 'Employee changed' | 'Password reset' | 'Password changed' | 'Settings changed' | 'List changed'
  | 'Log in' | 'Failed log in' | 'Log out';

/** One line of the audit log. Written together with the change it records; kept for good. */
export function audit(who: Pick<User, 'username' | 'name'>, action: Action, about: { code?: string; step?: number; details?: string } = {}): Write {
  const at = nowIso();
  return { put: { PK: lists.audit(dayOf(at)), SK: `${at}#${newId()}`, at, username: who.username, name: who.name, action, ...about } };
}

/** Tells open screens that something changed (GET /api/realtime). Never fails the request it follows. */
export async function touch(): Promise<void> {
  try { await db.write({ update: keys.realtime(), add: { revision: 1 } }); } catch (err) { console.error('Realtime update failed', err); }
}
