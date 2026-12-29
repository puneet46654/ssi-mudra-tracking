import { handle } from '../src/app.js';
import { clock, configure } from '../src/config.js';
import { MemoryStore } from '../src/db/memory-store.js';
import { db, useStore } from '../src/db/store.js';
import { hashPassword } from '../src/lib/passwords.js';
import { addStarterLists } from '../src/lib/starter-lists.js';
import { sessionCookie, userItem } from '../src/lib/users.js';

export const ORIGIN = 'https://mudra.test';
configure({ sessionSecret: 'test-session-secret-0123456789-abcdefghij', allowedOrigins: [ORIGIN], release: 'test' });

export const START = Date.parse('2026-12-29T05:00:00Z'); // 10:30 IST
let time = START;
clock.now = () => time;
export const setTime = (at) => { time = at; };
export const minutes = (count) => { time += count * 60_000; };

export const PASSWORD = 'test-1234-pass';
const credentials = await hashPassword(PASSWORD);
const person = (username, role, steps) => ({
  username, name: username[0].toUpperCase() + username.slice(1), role, department: 'Production', steps, isActive: true,
  ...credentials, createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
});
export const people = {
  admin: person('admin', 'admin', []),
  manager: person('manager', 'manager', []),
  asha: person('asha', 'employee', [1, 2, 3]),
  bala: person('bala', 'employee', [1, 2, 4]),
  all: person('allsteps', 'employee', Array.from({ length: 16 }, (_, i) => i + 1)),
};

/** A fresh table with the test people and the starter lists. */
export async function fresh(store = new MemoryStore()) {
  time = START;
  useStore(store);
  for (const user of Object.values(people)) await db.write({ put: userItem(user) });
  await addStarterLists();
  return store;
}

export async function call(method, path, options = {}) {
  const [rawPath, search = ''] = path.split('?');
  const res = await handle({
    rawPath, requestContext: { http: { method } },
    queryStringParameters: Object.fromEntries(new URLSearchParams(search)),
    headers: { origin: options.origin ?? ORIGIN },
    cookies: options.cookies ?? (options.as ? [sessionCookie(people[options.as]).split(';')[0]] : []),
    body: options.body === undefined ? undefined : JSON.stringify(options.body), isBase64Encoded: false,
  });
  return { status: res.statusCode, data: JSON.parse(res.body), cookies: res.cookies ?? [] };
}

export const NEEDLE = { typeId: 'needle-drivers', instrumentId: 'needle-drivers-large-needle-driver' };

/** An order with the given codes added. */
export async function orderWith(codes, quantity = codes.length) {
  const { data } = await call('POST', '/api/orders', { as: 'admin', body: { quantity, dueDate: '2027-01-16' } });
  for (const code of codes) {
    const res = await call('POST', `/api/orders/${data.order.no}/codes`, { as: 'admin', body: { ...NEEDLE, code } });
    if (res.status !== 201) throw new Error(res.data.message);
  }
  return data.order.no;
}

/** Runs an instrument through steps `from`..`to`: 5 minutes waiting and 10 minutes work at each. */
export async function work(code, from, to, as = 'all') {
  for (let step = from; step <= to; step++) {
    minutes(5);
    const a = await call('POST', `/api/steps/${step}/arrive`, { as, body: { code } });
    minutes(10);
    const c = await call('POST', `/api/steps/${step}/complete`, { as, body: { code } });
    if (a.status !== 200 || c.status !== 200) throw new Error(`Step ${step}: ${a.data.message ?? c.data.message}`);
  }
}
