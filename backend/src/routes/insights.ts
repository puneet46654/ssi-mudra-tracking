import { nowIso } from '../config';
import { lists } from '../db/keys';
import { db } from '../db/store';
import { HttpError, ok } from '../http';
import { dayOf, endOf, isDay, startOf } from '../lib/dates';
import { doneBetween, onTheLine, ticketsBetween, type Ticket } from '../lib/flow';
import { elapsed, getSettings } from '../lib/settings';
import { DEPARTMENTS, LAST_STEP, STEPS } from '../lib/steps';
import { allUsers, getUser, profileOf, requireRole } from '../lib/users';
import type { Handler } from '../router';
import { readRange } from './range';
import { publicInstrument, publicTicket } from './views';

const mean = (values: number[]) => (values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0);

/** GET /api/dashboard — everything on the line right now. */
export const dashboard: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const today = dayOf(nowIso());
  const [line, done, users, settings] = await Promise.all([onTheLine(), doneBetween(startOf(today), endOf(today)), allUsers(), getSettings()]);
  return ok({
    at: nowIso(), waitLimitMinutes: settings.waitLimitMinutes, submittedToday: done.length,
    steps: STEPS.map((step) => {
      const here = line.filter((i) => i.step === step.no);
      const count = (state: string) => here.filter((i) => i.state === state).length;
      return {
        ...step, progress: count('progress'), waiting: count('waiting'), held: count('held'),
        employees: users.filter((u) => u.isActive && u.role === 'employee' && u.steps.includes(step.no)).map((u) => u.name),
      };
    }),
    instruments: line.map((i) => ({
      ...publicInstrument(i),
      tooLong: i.state === 'waiting' && elapsed(i.since, nowIso(), settings) > settings.waitLimitMinutes * 60_000,
    })),
  });
};

/** GET /api/performance?from=&to=&step=&department= — tickets completed and step times per employee. */
export const performance: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const range = readRange(req);
  const step = Number(req.query.step || 0);
  const department = req.query.department ?? '';
  if (!Number.isInteger(step) || step < 0 || step > LAST_STEP || (department && !DEPARTMENTS.some((d) => d === department))) {
    throw new HttpError(400, 'This filter is not valid.');
  }
  const [all, line, users] = await Promise.all([ticketsBetween(range.start, range.end), onTheLine(), allUsers()]);
  const wanted = (row: { step: number }) => (!step || row.step === step) && (!department || STEPS[row.step - 1]!.department === department);
  const tickets = all.filter(wanted);
  const averages = new Map(STEPS.map((s) => [s.no, mean(tickets.filter((t) => t.step === s.no).map((t) => t.workedMs ?? 0))]));

  const employees = users.filter((u) => u.role === 'employee').map((user) => {
    const own = tickets.filter((t) => t.employee === user.username);
    return {
      username: user.username, name: user.name, department: user.department, steps: user.steps, isActive: user.isActive,
      completed: own.length, averageMs: mean(own.map((t) => t.workedMs ?? 0)),
      // What the same mix of steps takes on average, so quick and slow steps compare fairly.
      stepAverageMs: mean(own.map((t) => averages.get(t.step) ?? 0)),
      openNow: line.filter((i) => i.state === 'progress' && i.employee === user.username && wanted(i)).length,
    };
  }).filter((e) => e.completed || e.openNow || (e.isActive && e.steps.some((no) => wanted({ step: no }))))
    .sort((a, b) => b.completed - a.completed || a.name.localeCompare(b.name));
  return ok({
    from: range.from, to: range.to, employees,
    totals: { completed: tickets.length, averageMs: mean(tickets.map((t) => t.workedMs ?? 0)), openNow: line.filter((i) => i.state === 'progress' && wanted(i)).length },
  });
};

/** GET /api/performance/:username?from=&to= — every ticket one employee completed, newest first. */
export const employeeWork: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const range = readRange(req);
  const user = await getUser(req.params.username!);
  if (!user) throw new HttpError(404, 'This employee was not found.');
  const [tickets, line, settings] = await Promise.all([ticketsBetween(range.start, range.end), onTheLine(), getSettings()]);
  return ok({
    from: range.from, to: range.to, employee: profileOf(user),
    tickets: tickets.filter((t) => t.employee === user.username).reverse().map((t) => publicTicket(t, settings)),
    openNow: line.filter((i) => i.state === 'progress' && i.employee === user.username).map(publicInstrument),
  });
};

/** GET /api/reports?from=&to= — output, total time, first-pass rate and step times. */
export const reports: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const range = readRange(req);
  const [done, tickets, line, settings] = await Promise.all([doneBetween(range.start, range.end), ticketsBetween(range.start, range.end), onTheLine(), getSettings()]);
  const perDay = new Map(range.days.map((day) => [day, 0]));
  for (const i of done) { const day = dayOf(i.doneAt!); perDay.set(day, (perDay.get(day) ?? 0) + 1); }
  const total = (i: { startedAt?: string; doneAt?: string }) => elapsed(i.startedAt!, i.doneAt!, settings);
  const times = (step: number, field: keyof Pick<Ticket, 'workedMs' | 'waitedMs'>) =>
    mean(tickets.filter((t) => t.step === step && t[field] !== undefined).map((t) => t[field]!));
  return ok({
    from: range.from, to: range.to,
    completed: done.length, averageTotalMs: mean(done.map(total)),
    firstPassRate: done.length ? done.filter((i) => i.defects === 0).length / done.length : null,
    workInProgress: line.length,
    perDay: [...perDay].map(([day, count]) => ({ day, count })),
    stepTimes: STEPS.map((s) => ({ step: s.no, name: s.name, workingMs: times(s.no, 'workedMs'), waitingMs: times(s.no, 'waitedMs') })),
    instruments: done.reverse().map((i) => ({ ...publicInstrument(i), totalMs: total(i) })),
  });
};

/** GET /api/audit?day= — every action of one day, newest first. */
export const auditLog: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const day = req.query.day || dayOf(nowIso());
  if (!isDay(day)) throw new HttpError(400, 'Choose a valid date.');
  const rows = await db.query({ pk: lists.audit(day), desc: true });
  return ok({ day, entries: rows.map(({ SK, at, username, name, action, code, step, details }) => ({ id: SK, at, username, name, action, code, step, details })) });
};
