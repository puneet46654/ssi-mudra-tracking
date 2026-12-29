import { applied, ConditionFailed, holds, keyOf } from './store.js';

const id = (key) => `${key.PK}|${key.SK}`;
const order = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** In-memory table for tests, the local API server and for building the sample data. */
export class MemoryStore {
  items = new Map();

  async get(key) {
    const item = this.items.get(id(key));
    return item && structuredClone(item);
  }

  async query({ pk, index, begins, from, to, desc, limit }) {
    const [pkName, skName] = index ? [`${index}PK`, `${index}SK`] : ['PK', 'SK'];
    const rows = [...this.items.values()].filter((item) => {
      const sk = item[skName];
      return item[pkName] === pk && typeof sk === 'string'
        && (begins === undefined ? (from === undefined || sk >= from) && (to === undefined || sk <= to) : sk.startsWith(begins));
    }).sort((a, b) => order(a[skName], b[skName]));
    return structuredClone((desc ? rows.reverse() : rows).slice(0, limit));
  }

  async write(...writes) {
    const failed = writes.flatMap((write, i) => (holds(this.items.get(id(keyOf(write))), write.if) ? [] : [i]));
    if (failed.length) throw new ConditionFailed(failed);
    for (const write of writes) {
      const key = id(keyOf(write));
      const next = applied(this.items.get(key), write);
      if (next) this.items.set(key, structuredClone(next)); else this.items.delete(key);
    }
  }

  async status() { return { table: 'in-memory', status: 'ACTIVE' }; }
}
