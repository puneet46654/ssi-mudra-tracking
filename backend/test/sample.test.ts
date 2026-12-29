import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clock } from '../src/config';
import { MemoryStore } from '../src/db/memory-store';
import { useStore } from '../src/db/store';
import { buildSample } from '../src/sample/sample-data';
import { call } from './helpers';

test('the sample data is consistent and never in the future', async () => {
  const now = clock.now();
  const rows = await buildSample();
  assert.equal(clock.now(), now);
  assert.ok(rows.every((row) => !row.at || row.at <= new Date(now).toISOString()));
  const store = new MemoryStore();
  for (const row of rows) store.items.set(`${row.PK}|${row.SK}`, row);
  useStore(store);
  const cookie = (await call('POST', '/api/login', { body: { username: 'manager', password: 'Mudra-Local-1' } })).cookies[0]!.split(';')[0]!;
  const get = async (path: string) => (await call('GET', path, { cookies: [cookie] })).data;
  const board = await get('/api/dashboard');
  assert.ok(board.instruments.length > 20 && board.instruments.some((i: any) => i.state === 'held') && board.instruments.some((i: any) => i.tooLong));
  const report = await get('/api/reports?from=2026-12-16&to=2026-12-29');
  assert.ok(report.completed > 60 && report.firstPassRate > 0.8);
  for (const order of (await get('/api/orders')).orders) {
    const { instruments } = await get(`/api/orders/${order.no}`);
    assert.equal(instruments.length, order.added);
    assert.equal(instruments.filter((i: any) => i.state === 'done').length, order.completed);
  }
});
