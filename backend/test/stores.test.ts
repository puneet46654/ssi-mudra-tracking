import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import { after, describe, test } from 'node:test';
import { CreateTableCommand, DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DeleteCommand, GetCommand, PutCommand, TransactWriteCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
// @ts-expect-error no types
import dynalite from 'dynalite';
import tableDefinition from '../../infra/dynamodb-table.json' with { type: 'json' };
import { BrowserStore } from '../src/db/browser-store';
import { DynamoStore } from '../src/db/dynamo-store';
import { MemoryStore } from '../src/db/memory-store';
import { ConditionFailed, type Store } from '../src/db/store';
import { call, fresh, orderWith, work } from './helpers';

/** DynamoStore on dynalite, a local DynamoDB emulator that checks every expression. */
async function dynamo(): Promise<Store> {
  const server = dynalite({ createTableMs: 0 });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  after(() => server.close());
  const client = new DynamoDBClient({
    endpoint: `http://127.0.0.1:${server.address().port}`, region: 'local', credentials: { accessKeyId: 'local', secretAccessKey: 'local' },
  });
  const { BillingMode, AttributeDefinitions, KeySchema, GlobalSecondaryIndexes } = tableDefinition;
  await client.send(new CreateTableCommand({ TableName: 'test', BillingMode, AttributeDefinitions, KeySchema, GlobalSecondaryIndexes } as any));
  const store = new DynamoStore('test', client);
  while ((await store.status()).status !== 'ACTIVE') await new Promise((r) => setTimeout(r, 20));

  // The emulator has no transactions: run the parts one by one, and undo them when a condition fails.
  const doc = (store as any).doc;
  const send = doc.send.bind(doc);
  doc.send = async (command: any) => {
    if (!(command instanceof TransactWriteCommand)) return send(command);
    const undo: (() => Promise<unknown>)[] = [];
    const codes: string[] = [];
    for (const part of command.input.TransactItems as any[]) {
      const [kind, input] = Object.entries(part)[0] as [string, any];
      const { PK, SK } = input.Key ?? input.Item;
      const { Item } = await send(new GetCommand({ TableName: 'test', Key: { PK, SK } }));
      try {
        await send(kind === 'Put' ? new PutCommand(input) : kind === 'Update' ? new UpdateCommand(input) : new DeleteCommand(input));
        codes.push('None');
        undo.unshift(() => send(Item ? new PutCommand({ TableName: 'test', Item }) : new DeleteCommand({ TableName: 'test', Key: { PK, SK } })));
      } catch (err) {
        if ((err as Error).name !== 'ConditionalCheckFailedException') throw err;
        codes.push('ConditionalCheckFailed');
      }
    }
    if (codes.every((code) => code === 'None')) return {};
    for (const step of undo) await step();
    throw Object.assign(new Error('cancelled'), { name: 'TransactionCanceledException', CancellationReasons: codes.map((Code) => ({ Code })) });
  };
  return store;
}

const stores: [string, () => Promise<Store>][] = [
  ['memory', async () => new MemoryStore()],
  ['browser (IndexedDB)', async () => new BrowserStore(`test-${Math.random()}`)],
  ['DynamoDB', dynamo],
];

for (const [name, open] of stores) {
  describe(name, () => {
    test('reads, ranges, order and limits', async () => {
      const store = await open();
      for (const n of [3, 1, 2, 4]) await store.write({ put: { PK: 'A', SK: `T#${n}`, GSI1PK: 'L', GSI1SK: `${9 - n}`, n, empty: undefined } });
      await store.write({ put: { PK: 'A', SK: 'META', n: 0 } });
      await store.write({ put: { PK: 'AB', SK: 'T#1', n: 9 } });
      const numbers = async (q: object) => (await store.query(q as any)).map((i) => i.n);
      assert.deepEqual(await store.get({ PK: 'A', SK: 'T#1' }), { PK: 'A', SK: 'T#1', GSI1PK: 'L', GSI1SK: '8', n: 1 });
      assert.equal(await store.get({ PK: 'A', SK: 'none' }), undefined);
      assert.deepEqual(await numbers({ pk: 'A' }), [0, 1, 2, 3, 4]);
      assert.deepEqual(await numbers({ pk: 'A', begins: 'T#' }), [1, 2, 3, 4]);
      assert.deepEqual(await numbers({ pk: 'A', begins: 'T#', desc: true, limit: 2 }), [4, 3]);
      assert.deepEqual(await numbers({ pk: 'A', from: 'T#2', to: 'T#3' }), [2, 3]);
      assert.deepEqual(await numbers({ pk: 'A', from: 'T#3' }), [3, 4]);
      assert.deepEqual(await numbers({ pk: 'A', to: 'T#1' }), [0, 1]);
      assert.deepEqual(await numbers({ index: 'GSI1', pk: 'L' }), [4, 3, 2, 1]);
      assert.deepEqual(await numbers({ index: 'GSI1', pk: 'L', limit: 1 }), [4]);
      assert.deepEqual(await numbers({ index: 'GSI2', pk: 'L' }), []);
    });

    test('changes are conditional and all-or-nothing', async () => {
      const store = await open();
      const a = { PK: 'A', SK: '1' };
      const b = { PK: 'B', SK: '1' };
      await store.write({ put: { ...a, status: 'open', count: 1, name: 'x' }, if: { exists: false } });
      await assert.rejects(store.write({ put: { ...a }, if: { exists: false } }), ConditionFailed);
      await store.write({ update: a, set: { status: 'closed', name: undefined }, add: { count: 2, fresh: 1 }, remove: ['none'], if: { equals: { status: 'open', none: undefined } } });
      assert.deepEqual(await store.get(a), { ...a, status: 'closed', count: 3, fresh: 1 });
      await assert.rejects(
        store.write({ put: { ...b, n: 1 } }, { update: a, add: { count: 1 }, if: { equals: { status: 'open' } } }),
        (err: ConditionFailed) => err instanceof ConditionFailed && err.failed.join() === '1',
      );
      assert.equal(await store.get(b), undefined);
      assert.equal((await store.get(a))!.count, 3);
      await store.write({ delete: a, if: { exists: true } }, { put: { ...b, n: 1 } });
      assert.equal(await store.get(a), undefined);
      assert.equal((await store.get(b))!.n, 1);
    });

    test('an instrument goes from order to store', async () => {
      await fresh(await open());
      const no = await orderWith(['SPD M27102026 8792', 'SPD M27102026 8793']);
      await work('SPD M27102026 8792', 1, 3);
      await call('POST', '/api/steps/4/arrive', { as: 'all', body: { code: 'SPD M27102026 8792' } });
      await call('POST', '/api/steps/4/defective', { as: 'all', body: { code: 'SPD M27102026 8792', defectTypeId: 'surface-scratch', description: 'A scratch' } });
      const { defects } = (await call('GET', '/api/defects', { as: 'manager' })).data;
      assert.equal((await call('POST', `/api/defects/${defects[0].id}/close`, { as: 'admin', body: { solution: 'Repaired' } })).status, 200);
      await work('SPD M27102026 8792', 4, 16);
      const { order, instruments } = (await call('GET', `/api/orders/${no}`, { as: 'admin' })).data;
      assert.deepEqual([order.added, order.completed, order.status], [2, 1, 'open']);
      assert.deepEqual(instruments.map((i: any) => i.state).sort(), ['done', 'waiting']);
      const report = (await call('GET', '/api/reports', { as: 'manager' })).data;
      assert.deepEqual([report.completed, report.firstPassRate, report.workInProgress], [1, 0, 1]);
      assert.equal((await call('GET', '/api/audit', { as: 'admin' })).data.entries.length, 1 + 2 + 6 + 2 + 1 + 26); // order, codes, steps 1-3, step 4 defective, closed, steps 4-16
    });
  });
}
