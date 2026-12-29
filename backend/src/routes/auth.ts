import { nowIso } from '../config';
import { keys } from '../db/keys';
import { db } from '../db/store';
import { error, HttpError, json, ok } from '../http';
import { audit } from '../lib/audit';
import { hashPassword, verifyPassword } from '../lib/passwords';
import { getSettings } from '../lib/settings';
import {
  assertSameOrigin, clearSessionCookie, currentUser, getUser, isLocked, profileOf, recordFailure, requireRole, ROLES, sessionCookie, userItem,
} from '../lib/users';
import type { Handler } from '../router';

// Checked when the login ID is unknown, so the response time does not show which IDs exist.
const UNKNOWN = { passwordHash: '0'.repeat(128), passwordSalt: '0'.repeat(32) };

/** POST /api/login `{ username, password }` → session cookie and profile. */
export const login: Handler = async (req) => {
  assertSameOrigin(req);
  const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  if (!username || !password || username.length > 60 || password.length > 200) return error(400, 'Enter your login ID and password.');
  if (await isLocked(username)) return error(429, 'Too many failed attempts. Try again in 15 minutes.');

  const user = await getUser(username);
  const { passwordHash, passwordSalt } = user ?? UNKNOWN;
  const valid = await verifyPassword(password, passwordHash, passwordSalt);
  if (!user || !user.isActive || !valid) {
    await recordFailure(username);
    if (user) await db.write(audit(user, 'Failed log in'));
    return error(401, 'The login ID or password is not correct.');
  }
  await db.write({ update: keys.user(username), set: { lastLoginAt: nowIso() }, if: { exists: true } }, audit(user, 'Log in'));
  return json(200, { success: true, user: profileOf(user) }, [sessionCookie(user)]);
};

/** POST /api/logout */
export const logout: Handler = async (req) => {
  assertSameOrigin(req);
  const user = await currentUser(req);
  if (user) await db.write(audit(user, 'Log out'));
  return json(200, { success: true }, [clearSessionCookie()]);
};

/** GET /api/session — the signed-in user and the settings every screen needs, or 401. */
export const session: Handler = async (req) => {
  const user = await currentUser(req);
  return user ? ok({ user: profileOf(user), settings: await getSettings() }) : error(401, 'Please log in.', [clearSessionCookie()]);
};

/** POST /api/password `{ current, next }` — people change their own password; other devices are signed out. */
export const changePassword: Handler = async (req) => {
  const user = await requireRole(req, ...ROLES);
  const { current, next } = req.body;
  if (typeof next !== 'string' || next.length < 8 || next.length > 200) throw new HttpError(400, 'The new password needs at least 8 characters.');
  if (await isLocked(user.username)) throw new HttpError(429, 'Too many failed attempts. Try again in 15 minutes.');
  if (typeof current !== 'string' || current.length > 200 || !await verifyPassword(current, user.passwordHash, user.passwordSalt)) {
    await recordFailure(user.username);
    throw new HttpError(400, 'The present password is not correct.');
  }
  if (next === current) throw new HttpError(400, 'Choose a password different from the present one.');
  const changed = { ...user, ...await hashPassword(next), updatedAt: nowIso() };
  await db.write({ put: userItem(changed), if: { equals: { passwordHash: user.passwordHash } } }, audit(user, 'Password changed'));
  return json(200, { success: true }, [sessionCookie(changed)]);
};
