import { nowIso } from '../config.js';
import { keys, lists } from '../db/keys.js';
import { db } from '../db/store.js';
import { dayOf } from './dates.js';
import { newId } from './ids.js';

/** One line of the audit log. Written together with the change it records; kept for good. */
export function audit(who, action, about = {}) {
  const at = nowIso();
  return { put: { PK: lists.audit(dayOf(at)), SK: `${at}#${newId()}`, at, username: who.username, name: who.name, action, ...about } };
}

/** Tells open screens that something changed (GET /api/realtime). Never fails the request it follows. */
export async function touch() {
  try { await db.write({ update: keys.realtime(), add: { revision: 1 } }); } catch (err) { console.error('Realtime update failed', err); }
}
