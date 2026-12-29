import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { breakAt, DEFAULTS, elapsed, worked } from '../src/lib/settings';
import { call, fresh, minutes, NEEDLE, orderWith, PASSWORD, setTime } from './helpers';

const A = 'SPD M27102026 8792';
const HOUR = 3_600_000;
const at = (local: string) => new Date(`${local}:00+05:30`).toISOString();
const week = { start: '09:00', end: '18:00', days: [1, 2, 3, 4, 5, 6] };
beforeEach(async () => { await fresh(); });

const counting = (workHours: typeof week | null, breaks = [] as typeof DEFAULTS.breaks) => ({ workHours, breaks });
const save = (more: object) => call('PATCH', '/api/settings', { as: 'admin', body: { waitLimitMinutes: 90, workHours: null, breaks: [], codesAtStep1: false, nextOrderNo: 1001, ...more } });

test('only the work hours count', () => {
  assert.equal(elapsed(at('2026-12-28T17:00'), at('2026-12-29T10:00'), counting(null)), 17 * HOUR);
  assert.equal(elapsed(at('2026-12-28T17:00'), at('2026-12-29T10:00'), counting(week)), 2 * HOUR);
  assert.equal(elapsed(at('2026-12-26T17:00'), at('2026-12-28T10:00'), counting(week)), 2 * HOUR, 'Sunday 27 December is free');
  assert.equal(elapsed(at('2026-12-28T10:00'), at('2026-12-28T10:30'), counting(week)), HOUR / 2);
  assert.equal(elapsed(at('2026-12-28T19:00'), at('2026-12-28T20:00'), counting(week)), 0);
  assert.equal(elapsed(at('2026-12-28T10:00'), at('2026-12-28T09:00'), counting(week)), 0);
  assert.equal(worked(at('2026-12-28T19:00'), at('2026-12-28T20:00'), counting(week)), HOUR, 'overtime counts in full');
  const night = { start: '22:00', end: '06:00', days: [1] };
  assert.equal(elapsed(at('2026-12-28T20:00'), at('2026-12-29T12:00'), counting(night)), 8 * HOUR, 'the Monday night shift ends on Tuesday');
  assert.equal(elapsed(at('2026-12-29T01:00'), at('2026-12-29T02:00'), counting(night)), HOUR);
});

test('breaks do not count', () => {
  const { breaks } = DEFAULTS;
  const day = counting(null, breaks);
  assert.equal(elapsed(at('2026-12-28T09:50'), at('2026-12-28T10:20'), day), HOUR / 4);
  assert.equal(elapsed(at('2026-12-28T09:00'), at('2026-12-28T18:00'), day), 9 * HOUR - 80 * 60_000, '15 + 50 + 15 minutes of break');
  assert.equal(elapsed(at('2026-12-28T12:40'), at('2026-12-28T13:30'), day), HOUR / 6, 'only from 13:20');
  assert.equal(elapsed(at('2026-12-28T10:15'), at('2026-12-28T12:30'), day), 2.25 * HOUR);
  assert.equal(elapsed(at('2026-12-28T12:35'), at('2026-12-28T12:45'), day), 0);
  assert.equal(worked(at('2026-12-28T12:35'), at('2026-12-28T12:45'), day), HOUR / 6, 'work done in a break counts');
  assert.equal(elapsed(at('2026-12-26T17:00'), at('2026-12-28T10:30'), counting(week, breaks)), 2.25 * HOUR, 'no break is taken off a free Sunday');
  assert.deepEqual(breakAt(Date.parse(at('2026-12-28T13:19')), breaks), breaks[1]);
  assert.equal(breakAt(Date.parse(at('2026-12-28T13:20')), breaks), undefined);
});

test('settings are checked, used and written to the audit log', async () => {
  for (const bad of [{ waitLimitMinutes: 1 }, { waitLimitMinutes: '90' }, { workHours: { start: '9', end: '18:00', days: [1] } }, { workHours: { ...week, end: '09:00' } }, { workHours: { ...week, days: [] } }, { workHours: { ...week, days: [7] } }, { nextOrderNo: 0 },
    { breaks: undefined }, { breaks: [{ start: '10:15', end: '10:00' }] }, { breaks: [{ start: '10', end: '11:00' }] }, { breaks: [null] }, { breaks: [{ start: '10:00', end: '10:30' }, { start: '10:15', end: '10:45' }] }]) {
    assert.equal((await save(bad)).status, 400, JSON.stringify(bad));
  }
  assert.equal((await save({ waitLimitMinutes: 60, workHours: week, nextOrderNo: 500 })).status, 200);
  assert.deepEqual((await call('GET', '/api/session', { as: 'asha' })).data.settings, { waitLimitMinutes: 60, workHours: week, breaks: [], codesAtStep1: false });
  assert.match((await call('GET', '/api/audit', { as: 'admin' })).data.entries[0].details, /limit 60 min; work hours 09:00 to 18:00, Mon Tue Wed Thu Fri Sat; no breaks; next order 500/);

  setTime(Date.parse(at('2026-12-29T17:30')));
  assert.equal(await orderWith([A]), 500);
  const late = async () => (await call('GET', '/api/dashboard', { as: 'admin' })).data.instruments[0].tooLong;
  minutes(12 * 60); // 05:30 the next morning: only 30 minutes of work hours
  assert.equal(await late(), false);
  minutes(4 * 60 + 5); // 09:35
  assert.equal(await late(), true);
  assert.equal((await save({ nextOrderNo: 400 })).status, 400);
  assert.equal((await save({ nextOrderNo: 501 })).status, 200);
});

test('step times leave the night out', async () => {
  await save({ workHours: week });
  setTime(Date.parse(at('2026-12-29T17:00')));
  await orderWith([A]);
  const go = (step: number, action: string) => call('POST', `/api/steps/${step}/${action}`, { as: 'all', body: { code: A } });
  await go(1, 'arrive'); minutes(30); await go(1, 'complete');
  minutes(16 * 60); await go(2, 'arrive'); // 09:30 the next day
  const { steps, totals } = (await call('GET', '/api/instruments/SPDM271020268792', { as: 'admin' })).data;
  assert.equal(steps[0].ticket.workedMs, HOUR / 2);
  assert.equal(steps[1].ticket.waitedMs, HOUR);
  assert.equal(totals.onLineMs, 1.5 * HOUR);
});

test('employees of Step 1 add codes only when the administrator allows it', async () => {
  const order = await orderWith([], 1);
  const add = (as: 'asha' | 'all', step = 1) => call('POST', `/api/steps/${step}/codes`, { as, body: { ...NEEDLE, orderNo: order, code: A } });
  assert.equal((await add('asha')).status, 403);
  assert.equal((await call('GET', '/api/steps/1/codes', { as: 'asha' })).status, 403);
  await save({ codesAtStep1: true, nextOrderNo: order + 1 });
  assert.equal((await add('all', 2)).status, 403);
  assert.deepEqual((await call('GET', '/api/steps/1/codes', { as: 'asha' })).data.orders, [{ no: order, dueDate: '2027-01-16', left: 1 }]);
  assert.equal((await add('asha')).status, 201);
  assert.equal((await call('GET', '/api/steps/1', { as: 'asha' })).data.mine[0].display, A);
  assert.deepEqual((await call('GET', '/api/steps/1/codes', { as: 'asha' })).data.orders, []);
  assert.equal((await add('asha')).status, 409);
});

test('people change their own password', async () => {
  const change = (current: unknown, next: unknown, cookies: string[]) => call('POST', '/api/password', { cookies, body: { current, next } });
  const login = async (password: string) => call('POST', '/api/login', { body: { username: 'asha', password } });
  const old = [(await login(PASSWORD)).cookies[0]!.split(';')[0]!];
  assert.equal((await change(PASSWORD, 'new-password-1', [])).status, 401);
  assert.equal((await change('wrong', 'new-password-1', old)).status, 400);
  assert.equal((await change(PASSWORD, 'short', old)).status, 400);
  assert.equal((await change(PASSWORD, PASSWORD, old)).status, 400);
  const done = await change(PASSWORD, 'new-password-1', old);
  assert.equal(done.status, 200);
  assert.equal((await call('GET', '/api/session', { cookies: old })).status, 401, 'other devices are signed out');
  assert.equal((await call('GET', '/api/session', { cookies: [done.cookies[0]!.split(';')[0]!] })).status, 200);
  assert.equal((await login(PASSWORD)).status, 401);
  assert.equal((await login('new-password-1')).status, 200);
});

test('my work shows only my own completed tickets', async () => {
  await orderWith([A]);
  for (const action of ['arrive', 'complete']) { minutes(5); await call('POST', `/api/steps/1/${action}`, { as: 'asha', body: { code: A } }); }
  const { tickets } = (await call('GET', '/api/my-work?day=2026-12-29', { as: 'asha' })).data;
  assert.equal(tickets.length, 1);
  assert.equal(tickets[0].workedMs, 5 * 60_000);
  assert.equal((await call('GET', '/api/my-work', { as: 'bala' })).data.tickets.length, 0);
  const seen = (await call('GET', '/api/performance/asha?from=2026-12-01&to=2026-12-31', { as: 'manager' })).data;
  assert.equal(seen.tickets.length, 1);
  assert.equal(seen.employee.passwordHash, undefined);
  assert.equal((await call('GET', '/api/performance/nobody', { as: 'manager' })).status, 404);
  assert.equal((await call('GET', '/api/my-work?day=x', { as: 'asha' })).status, 400);
  assert.equal((await call('GET', '/api/my-work', { as: 'admin' })).status, 403);
});
