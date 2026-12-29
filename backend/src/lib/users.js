import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { clock, config, nowIso } from '../config.js';
import { keys, lists } from '../db/keys.js';
import { db } from '../db/store.js';
import { HttpError } from '../http.js';
import { newId } from './ids.js';
import { sameBytes } from './passwords.js';

/** @typedef {'admin' | 'manager' | 'employee'} Role */
export const ROLES = ['admin', 'manager', 'employee'];

/**
 * @typedef {object} User
 * @property {string} username
 * @property {string} name
 * @property {Role} role
 * @property {Department} department
 * @property {number[]} steps Steps a step employee can work on.
 * @property {boolean} isActive
 * @property {string} passwordHash
 * @property {string} passwordSalt
 * @property {string} createdAt
 * @property {string} updatedAt
 * @property {string} [lastLoginAt]
 */

/** What the screens may know about a user; never the password hash. */
export const profileOf = ({ username, name, role, department, steps, isActive, lastLoginAt }) =>
  ({ username, name, role, department, steps, isActive, lastLoginAt });

export const userItem = (user) => ({ ...user, ...keys.user(user.username), GSI1PK: lists.users, GSI1SK: user.username });
export const getUser = async (username) => await db.get(keys.user(username));
export const allUsers = async () => await db.query({ index: 'GSI1', pk: lists.users });

/* ---------- Session cookie ---------- */

export const SESSION_COOKIE = 'ssi_mudra_session';
/** One long shift. */
export const SESSION_SECONDS = 12 * 60 * 60;

const sign = (value) => bytesToHex(hmac(sha256, utf8ToBytes(config().sessionSecret), utf8ToBytes(value)));

/** Changes with the password, so a reset signs the person out everywhere. */
const credentialVersion = (user) => sign(`credentials:${user.username}:${user.passwordHash}:${user.passwordSalt}`).slice(0, 16);

const cookie = (value, maxAge) =>
  `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export function sessionCookie(user) {
  const payload = bytesToHex(utf8ToBytes(JSON.stringify({ u: user.username, t: clock.now(), v: credentialVersion(user) })));
  return cookie(`${payload}.${sign(payload)}`, SESSION_SECONDS);
}

export const clearSessionCookie = () => cookie('', 0);

/** The signed-in user, read from the table each time so a change of steps or status applies at once. */
export async function currentUser(req) {
  const pair = req.cookies.map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  const [payload, signature] = pair ? decodeURIComponent(pair.slice(SESSION_COOKIE.length + 1)).split('.') : [];
  if (!payload || !signature || !/^[0-9a-f]{64}$/.test(signature)) return null;
  if (!sameBytes(hexToBytes(signature), hexToBytes(sign(payload)))) return null;
  const { u, t, v } = JSON.parse(new TextDecoder().decode(hexToBytes(payload)));
  if (t > clock.now() + 60_000 || clock.now() - t > SESSION_SECONDS * 1000) return null;
  const user = await getUser(u);
  return user?.isActive && credentialVersion(user) === v ? user : null;
}

/** Throws 401/403 unless someone with one of the roles is signed in. Changes must come from our own site. */
export async function requireRole(req, ...roles) {
  if (req.method !== 'GET') assertSameOrigin(req);
  const user = await currentUser(req);
  if (!user) throw new HttpError(401, 'Please log in again.');
  if (!roles.includes(user.role)) throw new HttpError(403, 'You do not have access to this.');
  return user;
}

export function assertSameOrigin(req) {
  const { origin } = req.headers;
  if (origin && !config().allowedOrigins.includes(origin)) throw new HttpError(403, 'Requests from this site are not allowed.');
}

/* ---------- Failed logins: one item per failure, removed by the table's TTL ---------- */

const MAX_FAILURES = 5;
const LOCK_SECONDS = 15 * 60;

export async function isLocked(username) {
  const since = new Date(clock.now() - LOCK_SECONDS * 1000).toISOString();
  return (await db.query({ pk: `LOGINFAIL#${username}`, from: since, limit: MAX_FAILURES })).length >= MAX_FAILURES;
}

export const recordFailure = (username) =>
  db.write({ put: { PK: `LOGINFAIL#${username}`, SK: `${nowIso()}#${newId()}`, ttl: Math.floor(clock.now() / 1000) + LOCK_SECONDS } });
