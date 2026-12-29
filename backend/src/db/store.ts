/**
 * The database as the backend sees it: one table with PK/SK and two indexes (docs/data-model.md).
 * DynamoDB (dynamo-store.ts) is used on AWS; IndexedDB in the browser (browser-store.ts) for local use.
 * Both run the same conditions and all-or-nothing writes, so the rules are the same everywhere.
 */
export type Key = { PK: string; SK: string };
export type Item = Key & Record<string, any>;

/** Checked against the stored item before a write. `equals` with undefined means "not set". */
export type Condition = { exists?: boolean; equals?: Record<string, string | number | boolean | undefined> };

export type Write =
  | { put: Item; if?: Condition }
  | { update: Key; set?: Record<string, unknown>; add?: Record<string, number>; remove?: string[]; if?: Condition }
  | { delete: Key; if?: Condition };

export type Query = {
  /** Partition: PK, or GSI1PK/GSI2PK when `index` is given. */
  pk: string;
  index?: 'GSI1' | 'GSI2';
  begins?: string;
  /** Inclusive sort-key range. */
  from?: string;
  to?: string;
  desc?: boolean;
  limit?: number;
};

export interface Store {
  get(key: Key): Promise<Item | undefined>;
  query(query: Query): Promise<Item[]>;
  /** Writes everything or nothing. Throws ConditionFailed when a condition does not hold. */
  write(...writes: Write[]): Promise<void>;
  /** Name and status for GET /api/health. */
  status(): Promise<{ table: string; status: string }>;
}

export class ConditionFailed extends Error {
  /** @param failed positions of the writes whose condition did not hold */
  constructor(readonly failed: number[]) {
    super('A condition did not hold; nothing was written.');
    this.name = 'ConditionFailed';
  }
}

let current: Store | null = null;
export function useStore(store: Store): void { current = store; }

export const db: Store = {
  get: (key) => store().get(key),
  query: (query) => store().query(query),
  write: (...writes) => store().write(...writes),
  status: () => store().status(),
};

function store(): Store {
  if (!current) throw new Error('useStore() has not been called.');
  return current;
}

/* ---------- Shared by the stores that apply writes themselves (browser, memory) ---------- */

export function holds(item: Item | undefined, condition?: Condition): boolean {
  if (!condition) return true;
  if (condition.exists !== undefined && condition.exists !== !!item) return false;
  return Object.entries(condition.equals ?? {}).every(([name, value]) => item?.[name] === value);
}

export const keyOf = (write: Write): Key =>
  'put' in write ? { PK: write.put.PK, SK: write.put.SK } : 'update' in write ? write.update : write.delete;

/** The item after the write, or undefined when it is deleted. */
export function applied(item: Item | undefined, write: Write): Item | undefined {
  if ('delete' in write) return undefined;
  if ('put' in write) return clean(write.put);
  const next: Item = { ...(item ?? write.update), ...write.set };
  for (const [name, by] of Object.entries(write.add ?? {})) next[name] = (next[name] ?? 0) + by;
  for (const name of write.remove ?? []) delete next[name];
  return clean(next);
}

const clean = (item: Item): Item =>
  Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined)) as Item;
