import { applied, ConditionFailed, holds, keyOf } from './store.js';

const ITEMS = 'items';
const HIGH = '\uffff';

/**
 * The table in the browser's own storage (IndexedDB), for local use without AWS. Same keys and
 * indexes as DynamoDB. One readwrite transaction per write() keeps several tabs consistent.
 */
export class BrowserStore {
  opening = null;

  constructor(name = 'ssi-mudra-tracking') {
    this.name = name;
  }

  open() {
    this.opening ??= new Promise((resolve, reject) => {
      const request = indexedDB.open(this.name, 1);
      request.onupgradeneeded = () => {
        const items = request.result.createObjectStore(ITEMS, { keyPath: ['PK', 'SK'] });
        items.createIndex('GSI1', ['GSI1PK', 'GSI1SK']);
        items.createIndex('GSI2', ['GSI2PK', 'GSI2SK']);
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); this.opening = null; };
        resolve(request.result);
      };
      request.onerror = () => { this.opening = null; reject(request.error); };
    });
    return this.opening;
  }

  async get(key) {
    const items = (await this.open()).transaction(ITEMS).objectStore(ITEMS);
    return done(items.get([key.PK, key.SK]));
  }

  async query({ pk, index, begins, from, to, desc, limit }) {
    const items = (await this.open()).transaction(ITEMS).objectStore(ITEMS);
    const low = begins ?? from ?? '';
    const high = begins !== undefined ? begins + HIGH : to ?? HIGH;
    if (low > high) return [];
    const range = IDBKeyRange.bound([pk, low], [pk, high]);
    const rows = await done((index ? items.index(index) : items).getAll(range, desc ? undefined : limit));
    return desc ? rows.reverse().slice(0, limit) : rows;
  }

  async write(...writes) {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(ITEMS, 'readwrite');
      const items = tx.objectStore(ITEMS);
      let problem = null;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(problem ?? tx.error ?? new Error('The browser storage refused the change.'));
      const before = [];
      let waiting = writes.length;
      writes.forEach((write, i) => {
        const { PK, SK } = keyOf(write);
        const request = items.get([PK, SK]);
        request.onsuccess = () => {
          before[i] = request.result;
          if (--waiting) return;
          const failed = writes.flatMap((w, n) => (holds(before[n], w.if) ? [] : [n]));
          if (failed.length) { problem = new ConditionFailed(failed); tx.abort(); return; }
          writes.forEach((w, n) => {
            const next = applied(before[n], w);
            if (next) items.put(next); else { const key = keyOf(w); items.delete([key.PK, key.SK]); }
          });
        };
      });
    });
  }

  async status() { await this.open(); return { table: 'browser storage', status: 'ACTIVE' }; }

  /** Replaces everything in the browser table (sample data, or an empty start). */
  async replaceAll(rows) {
    const tx = (await this.open()).transaction(ITEMS, 'readwrite');
    const items = tx.objectStore(ITEMS);
    items.clear();
    for (const row of rows) items.put(row);
    await new Promise((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
  }

  /** Every row, for a backup file. */
  async all() {
    return done((await this.open()).transaction(ITEMS).objectStore(ITEMS).getAll());
  }

  async isEmpty() {
    return (await done(
      (await this.open()).transaction(ITEMS).objectStore(ITEMS).count())) === 0;
  }
}

function done(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
