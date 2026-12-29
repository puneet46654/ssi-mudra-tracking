/**
 * The database as the backend sees it: one table with PK/SK and two indexes (docs/data-model.md).
 * DynamoDB (dynamo-store.js) is used on AWS; IndexedDB in the browser (browser-store.js) for local use.
 * Both run the same conditions and all-or-nothing writes, so the rules are the same everywhere.
 *
 * @typedef {object} Key
 * @property {string} PK
 * @property {string} SK
 */

/** @typedef {Key & Record<string, any>} Item */

/**
 * Checked against the stored item before a write. `equals` with undefined means "not set".
 *
 * @typedef {object} Condition
 * @property {boolean} [exists]
 * @property {Record<string, string | number | boolean | undefined>} [equals]
 */

/**
 * @typedef {{ put: Item; if?: Condition } | { update: Key; set?: Record<string, unknown>; add?: Record<string, number>; remove?: string[]; if?: Condition } | { delete: Key; if?: Condition }} Write
 */

/**
 * @typedef {object} Query
 * @property {string} pk Partition: PK, or GSI1PK/GSI2PK when `index` is given.
 * @property {'GSI1' | 'GSI2'} [index]
 * @property {string} [begins]
 * @property {string} [from] Inclusive sort-key range.
 * @property {string} [to]
 * @property {boolean} [desc]
 * @property {number} [limit]
 */

/**
 * @typedef {object} Store
 * @property {(key: Key) => Promise<Item | undefined>} get
 * @property {(query: Query) => Promise<Item[]>} query
 * @property {(...writes: Write[]) => Promise<void>} write Writes everything or nothing. Throws ConditionFailed when a condition does not hold.
 * @property {() => Promise<{ table: string; status: string }>} status Name and status for GET /api/health.
 */

export class ConditionFailed extends Error {
  /** @param {number[]} failed positions of the writes whose condition did not hold */
  constructor(failed) {
    super('A condition did not hold; nothing was written.');
    this.name = 'ConditionFailed';
    this.failed = failed;
  }
}

let current = null;
export function useStore(store) { current = store; }

export const db = {
  get: (key) => store().get(key),
  query: (query) => store().query(query),
  write: (...writes) => store().write(...writes),
  status: () => store().status(),
};

function store() {
  if (!current) throw new Error('useStore() has not been called.');
  return current;
}

/* ---------- Shared by the stores that apply writes themselves (browser, memory) ---------- */

export function holds(item, condition) {
  if (!condition) return true;
  if (condition.exists !== undefined && condition.exists !== !!item) return false;
  return Object.entries(condition.equals ?? {}).every(([name, value]) => item?.[name] === value);
}

export const keyOf = (write) =>
  'put' in write ? { PK: write.put.PK, SK: write.put.SK } : 'update' in write ? write.update : write.delete;

/** The item after the write, or undefined when it is deleted. */
export function applied(item, write) {
  if ('delete' in write) return undefined;
  if ('put' in write) return clean(write.put);
  const next = { ...(item ?? write.update), ...write.set };
  for (const [name, by] of Object.entries(write.add ?? {})) next[name] = (next[name] ?? 0) + by;
  for (const name of write.remove ?? []) delete next[name];
  return clean(next);
}

const clean = (item) =>
  Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined));
