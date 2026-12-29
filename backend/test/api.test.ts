import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';
import { clock } from '../src/config';
import { db } from '../src/db/store';
import { keys } from '../src/db/keys';
import { readCode } from '../src/lib/code';
import { dayOf, endOf, startOf } from '../src/lib/dates';
import { call, fresh, minutes, NEEDLE, orderWith, PASSWORD, people, work } from './helpers';

const A = 'SPD M27102026 8792';
const KEY = 'SPDM271020268792';
beforeEach(async () => { await fresh(); });

const step = (no: number, action: string, code: string, as: keyof typeof people = 'all', more = {}) =>
  call('POST', `/api/steps/${no}/${action}`, { as, body: { code, ...more } });

test('codes are read in any spacing, and wrong ones are refused', () => {
  const code = readCode(' spd\nm27102026\n8792 ');
  assert.deepEqual(code, { key: KEY, display: A, short: 'SPD', date: '2026-10-27', number: '8792' });
  for (const bad of ['', 'SPD', 'SPD M27102026 879', 'SPD 27102026 8792', 'SPD M27102026 87921', 5]) assert.equal(typeof readCode(bad), 'string');
  for (const bad of ['SPD M45102026 8792', 'SPD M27132026 8792', 'SPD M29022026 8792', 'SPD M00012026 8792']) assert.match(readCode(bad) as string, /not a real date/);
});

test('a factory day runs from midnight to midnight in India', () => {
  assert.equal(dayOf('2026-12-28T18:29:59.999Z'), '2026-12-28');
  assert.equal(dayOf('2026-12-28T18:30:00.000Z'), '2026-12-29');
  assert.equal(startOf('2026-12-29'), '2026-12-28T18:30:00.000Z');
  assert.equal(endOf('2026-12-29'), '2026-12-29T18:29:59.999Z');
});

test('log in, session, log out', async () => {
  const wrong = await call('POST', '/api/login', { body: { username: 'admin', password: 'nope' } });
  assert.equal(wrong.status, 401);
  const res = await call('POST', '/api/login', { body: { username: ' ADMIN ', password: PASSWORD } });
  assert.equal(res.status, 200);
  assert.equal(res.data.user.passwordHash, undefined);
  assert.match(res.cookies[0]!, /HttpOnly; Secure; SameSite=Lax/);
  const cookies = [res.cookies[0]!.split(';')[0]!];
  assert.equal((await call('GET', '/api/session', { cookies })).data.user.username, 'admin');
  assert.equal((await call('GET', '/api/session', { cookies: [cookies[0]!.slice(0, -1) + (cookies[0]!.endsWith('0') ? '1' : '0')] })).status, 401);
  assert.equal((await call('GET', '/api/session', { cookies: ['ssi_mudra_session=abc.def'] })).status, 401);
  minutes(12 * 60 + 1);
  assert.equal((await call('GET', '/api/session', { cookies })).status, 401);
  assert.match((await call('POST', '/api/logout', {})).cookies[0]!, /Max-Age=0/);
});

test('five wrong passwords lock the login for 15 minutes', async () => {
  for (let i = 0; i < 5; i++) { minutes(1); await call('POST', '/api/login', { body: { username: 'asha', password: 'wrong' } }); }
  assert.equal((await call('POST', '/api/login', { body: { username: 'asha', password: PASSWORD } })).status, 429);
  minutes(16);
  assert.equal((await call('POST', '/api/login', { body: { username: 'asha', password: PASSWORD } })).status, 200);
});

test('every endpoint needs a login, the right role and our own site', async () => {
  const reads = ['dashboard', 'orders', 'orders/1001', 'instruments?q=87', `instruments/${KEY}`, 'defects', 'defects/x', 'performance', 'performance/asha', 'reports', 'audit', 'employees', 'catalog', 'defect-types', 'settings'];
  for (const path of reads) {
    assert.equal((await call('GET', `/api/${path}`)).status, 401, path);
    assert.equal((await call('GET', `/api/${path}`, { as: 'asha' })).status, 403, path);
  }
  assert.equal((await call('GET', '/api/steps/1', { as: 'admin' })).status, 403);
  assert.equal((await call('GET', '/api/employees', { as: 'manager' })).status, 403);
  const changes: [string, string][] = [
    ['POST', 'orders'], ['PATCH', 'orders/1'], ['DELETE', 'orders/1'], ['POST', 'orders/1/codes'], ['DELETE', `instruments/${KEY}`], ['POST', `instruments/${KEY}/correct`],
    ['POST', 'defects/x/close'], ['POST', 'employees'], ['PATCH', 'employees/asha'], ['POST', 'employees/asha/password'],
    ['POST', 'catalog/types'], ['POST', 'catalog/instruments'], ['PATCH', 'catalog/instruments/x'], ['POST', 'defect-types'], ['PATCH', 'defect-types/x'], ['PATCH', 'catalog/types/x'], ['PATCH', 'settings'],
  ];
  for (const [method, path] of changes) {
    assert.equal((await call(method, `/api/${path}`, { body: {} })).status, 401, path);
    assert.equal((await call(method, `/api/${path}`, { as: 'manager', body: {} })).status, 403, path);
    assert.equal((await call(method, `/api/${path}`, { as: 'admin', body: {}, origin: 'https://other.example' })).status, 403, path);
  }
  assert.equal((await call('POST', '/api/login', { body: { username: 'admin', password: PASSWORD }, origin: 'https://other.example' })).status, 403);
  assert.equal((await call('GET', '/api/none', { as: 'admin' })).status, 404);
  assert.equal((await call('PATCH', '/api/orders', { as: 'admin' })).status, 405);
});

test('orders: numbers follow each other, limits hold', async () => {
  const create = (quantity: unknown, dueDate: unknown = '2027-01-16') => call('POST', '/api/orders', { as: 'admin', body: { quantity, dueDate } });
  assert.equal((await call('GET', '/api/orders', { as: 'admin' })).data.nextNo, 1001);
  const made = await Promise.all([create(1), create(2), create(3)]);
  assert.deepEqual(made.map((r) => r.data.order.no).sort(), [1001, 1002, 1003]);
  for (const bad of [0, 501, 1.5, '4', null]) assert.equal((await create(bad)).status, 400);
  for (const bad of ['2026-12-28', '2027-02-31', '', null]) assert.equal((await create(1, bad)).status, 400, String(bad));

  const no = await orderWith([A], 1);
  const add = (code: string, order = no) => call('POST', `/api/orders/${order}/codes`, { as: 'admin', body: { ...NEEDLE, code } });
  assert.match((await add(A)).data.message, /already in this order/);
  assert.match((await add(A, 1001)).data.message, new RegExp(`already in Order ${no}`));
  assert.match((await add('SPD M27102026 8799')).data.message, /already has a code/);
  assert.match((await call('POST', `/api/orders/${no}/codes`, { as: 'admin', body: { code: A } })).data.message, /type first/);
  assert.match((await call('POST', `/api/orders/${no}/codes`, { as: 'admin', body: { typeId: 'scissors', instrumentId: NEEDLE.instrumentId, code: A } })).data.message, /Choose the instrument/);

  const change = (quantity: number) => call('PATCH', `/api/orders/${no}`, { as: 'admin', body: { quantity, dueDate: '2027-02-01' } });
  assert.equal((await change(3)).data.order.quantity, 3);
  await add('SPD M27102026 8799');
  assert.equal((await change(1)).status, 400);
  assert.equal((await call('DELETE', `/api/orders/${no}`, { as: 'admin' })).status, 409);
  assert.equal((await call('DELETE', '/api/orders/1001', { as: 'admin' })).status, 200);
  assert.equal((await call('GET', '/api/orders/1001', { as: 'admin' })).status, 404);
});

test('two codes added at once never pass the order quantity', async () => {
  const no = await orderWith([], 2);
  const codes = ['8701', '8702', '8703', '8704'];
  const results = await Promise.all(codes.map((n) => call('POST', `/api/orders/${no}/codes`, { as: 'admin', body: { ...NEEDLE, code: `SPD M27102026 ${n}` } })));
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 201, 409, 409]);
  assert.equal((await call('GET', `/api/orders/${no}`, { as: 'admin' })).data.order.added, 2);
});

test('a wrong code can be removed only before work starts', async () => {
  const no = await orderWith([A], 2);
  assert.equal((await call('DELETE', `/api/instruments/${KEY}`, { as: 'admin' })).status, 200);
  assert.equal((await call('GET', `/api/orders/${no}`, { as: 'admin' })).data.order.added, 0);
  await call('POST', `/api/orders/${no}/codes`, { as: 'admin', body: { ...NEEDLE, code: A } });
  await step(1, 'arrive', A);
  assert.equal((await call('DELETE', `/api/instruments/${KEY}`, { as: 'admin' })).status, 409);
});

test('steps follow their order and tickets belong to one employee', async () => {
  await orderWith([A]);
  assert.match((await step(2, 'arrive', A)).data.message, /at Step 1, RFID burn/);
  assert.equal((await step(4, 'arrive', A, 'asha')).status, 403);
  assert.equal((await step(1, 'arrive', 'SPD M27102026 0001')).status, 404);
  assert.equal((await step(1, 'complete', A)).status, 409);
  const both = await Promise.all([step(1, 'arrive', A, 'asha'), step(1, 'arrive', A, 'bala')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
  const [owner, other] = both[0]!.status === 200 ? ['asha', 'bala'] as const : ['bala', 'asha'] as const;
  assert.match((await step(1, 'arrive', A, other)).data.message, /already has this instrument/);
  assert.equal((await step(1, 'complete', A, other)).status, 403);
  assert.equal((await step(1, 'complete', A, owner)).status, 200);
  assert.equal((await step(1, 'complete', A, owner)).status, 409);
  const view = (await call('GET', '/api/steps/2', { as: other })).data;
  assert.equal(view.waiting[0].display, A);
  assert.deepEqual(view.mine, []);
});

test('step times, waiting times and today’s figures', async () => {
  await orderWith([A]);
  await work(A, 1, 2);
  const view = (await call('GET', '/api/steps/2', { as: 'all' })).data;
  assert.deepEqual(view.today, { completed: 1, averageMs: 600_000 });
  minutes(7);
  const { steps, totals, instrument } = (await call('GET', `/api/instruments/${KEY}`, { as: 'manager' })).data;
  assert.equal(steps[0].ticket.waitedMs, undefined);
  assert.equal(steps[1].ticket.waitedMs, 300_000);
  assert.deepEqual(steps.slice(0, 4).map((s: any) => s.status), ['completed', 'completed', 'waiting', 'none']);
  assert.deepEqual(totals, { onLineMs: 32 * 60_000, workingMs: 20 * 60_000, waitingMs: 12 * 60_000 });
  minutes(90 + 50); // over lunch, which does not count
  const { instruments } = (await call('GET', '/api/dashboard', { as: 'manager' })).data;
  assert.equal(instruments[0].tooLong, true);
});

test('a defect holds the instrument until the administrator closes it', async () => {
  await orderWith([A]);
  await work(A, 1, 3);
  await step(4, 'arrive', A);
  const defective = (more: object) => step(4, 'defective', A, 'all', more);
  assert.equal((await defective({ description: 'A scratch' })).status, 400);
  assert.equal((await defective({ defectTypeId: 'surface-scratch', description: ' ' })).status, 400);
  assert.equal((await defective({ defectTypeId: 'surface-scratch', description: 'A scratch' })).status, 200);
  assert.match((await step(4, 'arrive', A)).data.message, /held: Surface scratch/);
  assert.equal((await call('GET', '/api/steps/4', { as: 'bala' })).data.held[0].defectName, 'Surface scratch');

  const { defects } = (await call('GET', '/api/defects', { as: 'manager' })).data;
  const { defect, workedBefore } = (await call('GET', `/api/defects/${defects[0].id}`, { as: 'manager' })).data;
  assert.equal(defect.status, 'held');
  assert.deepEqual(workedBefore.map((w: any) => w.step), [1, 2, 3]);
  const close = (solution: string) => call('POST', `/api/defects/${defect.id}/close`, { as: 'admin', body: { solution } });
  assert.equal((await close('Magic')).status, 400);
  assert.equal((await close('Repaired')).status, 200);
  assert.equal((await close('Repaired')).status, 409);
  await work(A, 4, 16);
  const trace = (await call('GET', `/api/instruments/${KEY}`, { as: 'manager' })).data;
  assert.equal(trace.instrument.state, 'done');
  assert.equal(trace.steps[3].earlier[0].status, 'defective');
  assert.equal((await call('GET', '/api/defect-types', { as: 'admin' })).data.types.find((t: any) => t.id === 'surface-scratch').usedThisMonth, 1);
});

test('held instruments stay in the defect list after the month ends', async () => {
  await orderWith([A]);
  await step(1, 'arrive', A);
  await step(1, 'defective', A, 'all', { defectTypeId: 'other', description: 'Something' });
  minutes(10 * 24 * 60);
  assert.equal(dayOf(clock.now()), '2027-01-08');
  assert.equal((await call('GET', '/api/defects', { as: 'admin' })).data.defects.length, 1);
});

test('the administrator can send an instrument back, with a reason', async () => {
  const no = await orderWith([A]);
  await work(A, 1, 16);
  assert.equal((await call('GET', `/api/orders/${no}`, { as: 'admin' })).data.order.status, 'completed');
  const correct = (to: number, reason = 'Pressed by mistake') => call('POST', `/api/instruments/${KEY}/correct`, { as: 'admin', body: { step: to, reason } });
  assert.equal((await correct(12, 'no')).status, 400);
  assert.equal((await correct(17)).status, 400);
  assert.equal((await correct(12)).status, 200);
  assert.equal((await correct(12)).status, 400);
  assert.equal((await correct(13)).status, 400);
  assert.equal((await call('GET', `/api/orders/${no}`, { as: 'admin' })).data.order.completed, 0);
  await step(12, 'arrive', A);
  minutes(1);
  assert.equal((await correct(12)).status, 200); // releases a ticket left open
  minutes(1);
  assert.equal((await step(12, 'arrive', A, 'all')).status, 200);
  await step(12, 'complete', A);
  const trace = (await call('GET', `/api/instruments/${KEY}`, { as: 'admin' })).data;
  assert.deepEqual(trace.steps.slice(11, 14).map((s: any) => s.status), ['completed', 'waiting', 'none']);
  await work(A, 13, 16);
  assert.equal((await call('GET', '/api/reports', { as: 'admin' })).data.completed, 1);
  const { entries } = (await call('GET', '/api/audit', { as: 'admin' })).data;
  assert.match(entries.find((e: any) => e.action === 'Corrected').details, /Reason: Pressed by mistake/);
});

test('search finds instruments by part of the code or the name', async () => {
  await orderWith([A, 'SPD M27102026 9001']);
  await work(A, 1, 16);
  const find = async (q: string) => (await call('GET', `/api/instruments?q=${encodeURIComponent(q)}`, { as: 'manager' })).data.instruments.map((i: any) => i.display);
  assert.deepEqual(await find('8792'), [A]);
  assert.deepEqual(await find(A), [A]);
  assert.equal((await find('needle')).length, 2);
  assert.deepEqual(await find('x'), []);
  assert.deepEqual(await find('SPD M01012026 0001'), []);
});

test('performance compares employees over the same steps', async () => {
  const codes = ['8701', '8702'].map((n) => `SPD M27102026 ${n}`);
  await orderWith(codes);
  for (const [i, who] of (['asha', 'bala'] as const).entries()) {
    await step(1, 'arrive', codes[i]!, who);
    minutes(i ? 20 : 10);
    await step(1, 'complete', codes[i]!, who);
  }
  const { employees, totals } = (await call('GET', '/api/performance?step=1', { as: 'manager' })).data;
  const asha = employees.find((e: any) => e.username === 'asha');
  assert.deepEqual([asha.completed, asha.averageMs, asha.stepAverageMs], [1, 600_000, 900_000]);
  assert.equal(totals.completed, 2);
  assert.equal((await call('GET', '/api/performance?department=Store', { as: 'manager' })).data.totals.completed, 0);
  for (const bad of ['step=99', 'department=X', 'from=2026-13-01', 'from=2026-12-30&to=2026-12-01', 'from=2020-01-01']) {
    assert.equal((await call('GET', `/api/performance?${bad}`, { as: 'manager' })).status, 400, bad);
  }
});

test('reports work across the month boundary', async () => {
  await orderWith([A]);
  minutes(3 * 24 * 60 - 6 * 60); // 1 January, before dawn in India, still 31 December in UTC
  await work(A, 1, 16);
  const report = (await call('GET', '/api/reports?from=2027-01-01&to=2027-01-02', { as: 'admin' })).data;
  assert.equal(report.completed, 1);
  assert.deepEqual(report.perDay, [{ day: '2027-01-01', count: 1 }, { day: '2027-01-02', count: 0 }]);
  assert.equal(report.stepTimes[1].workingMs, 600_000);
  assert.equal(report.averageTotalMs, (16 * 15 - 5) * 60_000);
});

test('employees: first password, changes, reset and the last administrator', async () => {
  const fields = { name: 'Lata Verma', role: 'employee', department: 'Store', steps: [16] };
  const add = (more = {}) => call('POST', '/api/employees', { as: 'admin', body: { ...fields, username: 'lata.verma', ...more } });
  for (const bad of [{ name: '' }, { username: 'a b' }, { username: 'x' }, { role: 'boss' }, { department: '' }, { steps: [17] }]) assert.equal((await add(bad)).status, 400);
  const { password } = (await add()).data;
  assert.match(password, /^[a-z]{4}-\d{4}-[a-z]{4}$/);
  assert.equal((await add()).status, 409);
  const signIn = (p: string) => call('POST', '/api/login', { body: { username: 'lata.verma', password: p } });
  const cookies = [(await signIn(password)).cookies[0]!.split(';')[0]!];
  assert.equal((await call('GET', '/api/steps/16', { cookies })).status, 200);

  const next = (await call('POST', '/api/employees/lata.verma/password', { as: 'admin', body: {} })).data.password;
  assert.equal((await call('GET', '/api/session', { cookies })).status, 401);
  assert.equal((await signIn(password)).status, 401);
  assert.equal((await signIn(next)).status, 200);
  const change = (username: string, body: object) => call('PATCH', `/api/employees/${username}`, { as: 'admin', body: { ...fields, isActive: true, ...body } });
  assert.equal((await change('lata.verma', { isActive: false })).status, 200);
  assert.equal((await signIn(next)).status, 401);
  assert.equal((await change('admin', { role: 'manager' })).status, 400);
  assert.ok(!JSON.stringify((await call('GET', '/api/employees', { as: 'admin' })).data).includes('passwordHash'));
  const log = JSON.stringify((await call('GET', '/api/audit', { as: 'admin' })).data);
  assert.ok(!log.includes(password) && !log.includes(next));
});

test('lists: 10 types, 73 instruments, 17 names to check', async () => {
  const { types, instruments } = (await call('GET', '/api/catalog', { as: 'admin' })).data;
  assert.deepEqual([types.length, instruments.length, instruments.filter((i: any) => i.checkName).length], [10, 73, 17]);
  const cut = instruments.find((i: any) => i.name === 'Curved Bipolar…');
  const save = (body: object) => call('PATCH', `/api/catalog/instruments/${cut.id}`, { as: 'admin', body });
  assert.equal((await save({ name: 'XpertSeal' })).status, 409);
  const renamed = (await save({ name: 'Curved Bipolar Dissector' })).data.instrument;
  assert.equal(renamed.checkName, false);
  await save({ name: 'Curved Bipolar Dissector', hidden: true });
  const no = await orderWith([], 1);
  assert.equal((await call('POST', `/api/orders/${no}/codes`, { as: 'admin', body: { typeId: cut.typeId, instrumentId: cut.id, code: A } })).status, 400);

  const added = await call('POST', '/api/defect-types', { as: 'admin', body: { name: 'Loose screw' } });
  assert.equal(added.status, 201);
  assert.equal((await call('POST', '/api/defect-types', { as: 'admin', body: { name: 'loose SCREW' } })).status, 409);
  await call('PATCH', `/api/defect-types/${added.data.type.id}`, { as: 'admin', body: { name: 'Loose screw', hidden: true } });
  assert.ok(!(await call('GET', '/api/steps/1', { as: 'all' })).data.defectTypes.some((t: any) => t.name === 'Loose screw'));
});

test('every change moves the realtime revision', async () => {
  const revision = async () => (await call('GET', '/api/realtime')).data.revision;
  const before = await revision();
  await orderWith([A]);
  await step(1, 'arrive', A);
  assert.equal(await revision(), before + 3);
  assert.equal((await db.get(keys.realtime()))!.revision, before + 3);
});
