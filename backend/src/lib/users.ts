import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/hashes/utils.js';
import { clock, config, nowIso } from '../config';
import { keys, lists } from '../db/keys';
import { db, type Item } from '../db/store';
import { HttpError } from '../http';
import type { Request } from '../router';
import { newId } from './ids';
import { sameBytes } from './passwords';
import type { Department } from './steps';

export type Role = 'admin' | 'manager' | 'employee';
export const ROLES: Role[] = ['admin', 'manager', 'employee'];

export type User = {
  username: string;
  name: string;
  role: Role;
  department: Department;
  /** Steps a step employee can work on. */
  steps: number[];
  isActive: boolean;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
};

/** What the screens may know about a user; never the password hash. */
export type Profile = Pick<User, 'username' | 'name' | 'role' | 'department' | 'steps' | 'isActive' | 'lastLoginAt'>;
export const profileOf = ({ username, name, role, department, steps, isActive, lastLoginAt }: User): Profile =>
  ({ username, name, role, department, steps, isActive, lastLoginAt });

export const userItem = (user: User): Item => ({ ...user, ...keys.user(user.username), GSI1PK: lists.users, GSI1SK: user.username });
export const getUser = async (username: string) => await db.get(keys.user(username)) as (Item & User) | undefined;
export const allUsers = async () => await db.query({ index: 'GSI1', pk: lists.users }) as (Item & User)[];

/* ---------- Session cookie ---------- */

export const SESSION_COOKIE = 'ssi_mudra_session';
/** One long shift. */
export const SESSION_SECONDS = 12 * 60 * 60;

const sign = (value: string) => bytesToHex(hmac(sha256, utf8ToBytes(config().sessionSecret), utf8ToBytes(value)));

/** Changes with the password, so a reset signs the person out everywhere. */
const credentialVersion = (user: User) => sign(`credentials:${user.username}:${user.passwordHash}:${user.passwordSalt}`).slice(0, 16);

const cookie = (value: string, maxAge: number) =>
  `${SESSION_COOKIE}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

export function sessionCookie(user: User): string {
  const payload = bytesToHex(utf8ToBytes(JSON.stringify({ u: user.username, t: clock.now(), v: credentialVersion(user) })));
  return cookie(`${payload}.${sign(payload)}`, SESSION_SECONDS);
}

export const clearSessionCookie = () => cookie('', 0);

/** The signed-in user, read from the table each time so a change of steps or status applies at once. */
export async function currentUser(req: Request): Promise<User | null> {
  const pair = req.cookies.map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  const [payload, signature] = pair ? decodeURIComponent(pair.slice(SESSION_COOKIE.length + 1)).split('.') : [];
  if (!payload || !signature || !/^[0-9a-f]{64}$/.test(signature)) return null;
  if (!sameBytes(hexToBytes(signature), hexToBytes(sign(payload)))) return null;
  const { u, t, v } = JSON.parse(new TextDecoder().decode(hexToBytes(payload))) as { u: string; t: number; v: string };
  if (t > clock.now() + 60_000 || clock.now() - t > SESSION_SECONDS * 1000) return null;
  const user = await getUser(u);
  return user?.isActive && credentialVersion(user) === v ? user : null;
}

/** Throws 401/403 unless someone with one of the roles is signed in. Changes must come from our own site. */
export async function requireRole(req: Request, ...roles: Role[]): Promise<User> {
  if (req.method !== 'GET') assertSameOrigin(req);
  const user = await currentUser(req);
  if (!user) throw new HttpError(401, 'Please log in again.');
  if (!roles.includes(user.role)) throw new HttpError(403, 'You do not have access to this.');
  return user;
}

export function assertSameOrigin(req: Request): void {
  const { origin } = req.headers;
  if (origin && !config().allowedOrigins.includes(origin)) throw new HttpError(403, 'Requests from this site are not allowed.');
}

/* ---------- Failed logins: one item per failure, removed by the table's TTL ---------- */

const MAX_FAILURES = 5;
const LOCK_SECONDS = 15 * 60;

export async function isLocked(username: string): Promise<boolean> {
  const since = new Date(clock.now() - LOCK_SECONDS * 1000).toISOString();
  return (await db.query({ pk: `LOGINFAIL#${username}`, from: since, limit: MAX_FAILURES })).length >= MAX_FAILURES;
}

export const recordFailure = (username: string) =>
  db.write({ put: { PK: `LOGINFAIL#${username}`, SK: `${nowIso()}#${newId()}`, ttl: Math.floor(clock.now() / 1000) + LOCK_SECONDS } });
