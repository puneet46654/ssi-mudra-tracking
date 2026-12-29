import { applied, ConditionFailed, holds, keyOf, type Item, type Key, type Query, type Store, type Write } from './store';

const ITEMS = 'items';
const HIGH = '\uffff';

/**
 * The table in the browser's own storage (IndexedDB), for local use without AWS. Same keys and
 * indexes as DynamoDB. One readwrite transaction per write() keeps several tabs consistent.
 */
export class BrowserStore implements Store {
  private opening: Promise<IDBDatabase> | null = null;

  constructor(private readonly name = 'ssi-mudra-tracking') {}

  private open(): Promise<IDBDatabase> {
    this.opening ??= new Promise<IDBDatabase>((resolve, reject) => {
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

  async get(key: Key): Promise<Item | undefined> {
    const items = (await this.open()).transaction(ITEMS).objectStore(ITEMS);
    return done(items.get([key.PK, key.SK]));
  }

  async query({ pk, index, begins, from, to, desc, limit }: Query): Promise<Item[]> {
    const items = (await this.open()).transaction(ITEMS).objectStore(ITEMS);
    const low = begins ?? from ?? '';
    const high = begins !== undefined ? begins + HIGH : to ?? HIGH;
    if (low > high) return [];
    const range = IDBKeyRange.bound([pk, low], [pk, high]);
    const rows = await done<Item[]>((index ? items.index(index) : items).getAll(range, desc ? undefined : limit));
    return desc ? rows.reverse().slice(0, limit) : rows;
  }

  async write(...writes: Write[]): Promise<void> {
    const database = await this.open();
    return new Promise((resolve, reject) => {
      const tx = database.transaction(ITEMS, 'readwrite');
      const items = tx.objectStore(ITEMS);
      let problem: Error | null = null;
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(problem ?? tx.error ?? new Error('The browser storage refused the change.'));
      const before: (Item | undefined)[] = [];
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
  async replaceAll(rows: Item[]): Promise<void> {
    const tx = (await this.open()).transaction(ITEMS, 'readwrite');
    const items = tx.objectStore(ITEMS);
    items.clear();
    for (const row of rows) items.put(row);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onabort = () => reject(tx.error); });
  }

  /** Every row, for a backup file. */
  async all(): Promise<Item[]> {
    return done<Item[]>((await this.open()).transaction(ITEMS).objectStore(ITEMS).getAll());
  }

  async isEmpty(): Promise<boolean> {
    return (await done(
      (await this.open()).transaction(ITEMS).objectStore(ITEMS).count())) === 0;
  }
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
