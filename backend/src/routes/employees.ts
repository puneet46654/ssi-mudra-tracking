import { nowIso } from '../config';
import { ConditionFailed, db } from '../db/store';
import { HttpError, ok } from '../http';
import { audit, touch } from '../lib/audit';
import { hashPassword, newPassword } from '../lib/passwords';
import { DEPARTMENTS, LAST_STEP } from '../lib/steps';
import { allUsers, getUser, profileOf, requireRole, ROLES, userItem, type Role, type User } from '../lib/users';
import type { Handler } from '../router';

const USERNAME = /^[a-z0-9][a-z0-9._-]{2,39}$/;

function readFields(body: Record<string, unknown>) {
  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 80) throw new HttpError(400, 'Enter the full name.');
  const role = ROLES.find((r) => r === body.role);
  if (!role) throw new HttpError(400, 'Choose the role.');
  const department = DEPARTMENTS.find((d) => d === body.department);
  if (!department) throw new HttpError(400, 'Choose the department.');
  const steps = Array.isArray(body.steps) ? [...new Set(body.steps)] : [];
  if (!steps.every((s): s is number => Number.isInteger(s) && (s as number) >= 1 && (s as number) <= LAST_STEP)) throw new HttpError(400, 'The steps are not valid.');
  return { name, role, department, steps: role === 'employee' ? steps.sort((a, b) => a - b) : [] };
}

/** Someone must always be able to manage the application. */
async function keepOneAdmin(user: User, next: { role: Role; isActive: boolean }) {
  if (user.role !== 'admin' || !user.isActive || (next.role === 'admin' && next.isActive)) return;
  const others = (await allUsers()).filter((u) => u.role === 'admin' && u.isActive && u.username !== user.username);
  if (!others.length) throw new HttpError(400, 'At least one active administrator must remain.');
}

/** GET /api/employees */
export const listEmployees: Handler = async (req) => {
  await requireRole(req, 'admin');
  return ok({ employees: (await allUsers()).map(profileOf).sort((a, b) => (a.steps[0] ?? 99) - (b.steps[0] ?? 99) || a.name.localeCompare(b.name)) });
};

/** POST /api/employees `{ name, username, role, department, steps }` — answers with the first password, shown once. */
export const postEmployee: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const fields = readFields(req.body);
  const username = typeof req.body.username === 'string' ? req.body.username.trim().toLowerCase() : '';
  if (!USERNAME.test(username)) throw new HttpError(400, 'The login ID needs 3 to 40 characters: small letters, numbers, dot or hyphen.');
  const password = newPassword();
  const now = nowIso();
  const user: User = { username, ...fields, isActive: true, ...await hashPassword(password), createdAt: now, updatedAt: now };
  try {
    await db.write({ put: userItem(user), if: { exists: false } }, audit(by, 'Employee added', { details: `${user.name} (${username})` }));
  } catch (err) {
    if (err instanceof ConditionFailed) throw new HttpError(409, `The login ID ${username} is already used.`);
    throw err;
  }
  await touch();
  return ok({ employee: profileOf(user), password }, 201);
};

/** PATCH /api/employees/:username `{ name, role, department, steps, isActive }` */
export const patchEmployee: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const user = await getUser(req.params.username!);
  if (!user) throw new HttpError(404, 'This employee was not found.');
  const next = { ...readFields(req.body), isActive: req.body.isActive !== false };
  if (user.username === by.username && (next.role !== user.role || !next.isActive)) throw new HttpError(400, 'You cannot change your own role or status.');
  await keepOneAdmin(user, next);
  const changes = (['name', 'role', 'department', 'steps', 'isActive'] as const)
    .filter((field) => String(user[field]) !== String(next[field]))
    .map((field) => (field === 'isActive' ? (next.isActive ? 'active' : 'inactive') : `${field}: ${String(next[field]) || 'none'}`));
  if (changes.length) {
    await db.write(
      { put: userItem({ ...user, ...next, updatedAt: nowIso() }), if: { exists: true } },
      audit(by, 'Employee changed', { details: `${user.name} (${user.username}), ${changes.join('; ')}` }),
    );
    await touch();
  }
  return ok({ employee: profileOf({ ...user, ...next }) });
};

/** POST /api/employees/:username/password — sets a new password, shown once. Signs the person out everywhere. */
export const resetPassword: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const user = await getUser(req.params.username!);
  if (!user) throw new HttpError(404, 'This employee was not found.');
  const password = newPassword();
  await db.write(
    { put: userItem({ ...user, ...await hashPassword(password), updatedAt: nowIso() }), if: { exists: true } },
    audit(by, 'Password reset', { details: `${user.name} (${user.username})` }),
  );
  return ok({ password });
};
