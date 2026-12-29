import type { Key } from './store';

/** Key builders. Keep in step with docs/data-model.md. */
export const pad = (n: number, size = 2) => String(n).padStart(size, '0');

export const keys = {
  user: (username: string): Key => ({ PK: `USER#${username.trim().toLowerCase()}`, SK: 'META' }),
  order: (no: number): Key => ({ PK: `ORDER#${no}`, SK: 'META' }),
  instrument: (code: string): Key => ({ PK: `INST#${code}`, SK: 'META' }),
  ticket: (code: string, step: number, arrivedAt: string): Key => ({ PK: `INST#${code}`, SK: `TICKET#${pad(step)}#${arrivedAt}` }),
  defect: (id: string): Key => ({ PK: `DEFECT#${id}`, SK: 'META' }),
  type: (id: string): Key => ({ PK: 'CATALOG', SK: `TYPE#${id}` }),
  catalogItem: (id: string): Key => ({ PK: 'CATALOG', SK: `ITEM#${id}` }),
  defectType: (id: string): Key => ({ PK: 'DEFECTTYPES', SK: `TYPE#${id}` }),
  counter: (name: string): Key => ({ PK: `COUNTER#${name}`, SK: 'META' }),
  settings: (): Key => ({ PK: 'SETTINGS', SK: 'GLOBAL' }),
  realtime: (): Key => ({ PK: 'REALTIME', SK: 'GLOBAL' }),
};

/** Index partitions used for listings. */
export const lists = {
  users: 'USERS',
  orders: 'ORDERS',
  /** Instruments between Step 1 and Step 16. Sort key: step, then state, then waiting-since time. */
  line: 'LINE',
  /** Instruments received in store, by time. */
  done: 'DONE',
  defects: 'DEFECTS',
  orderInstruments: (no: number) => `ORDER#${no}`,
  /** Completed tickets, one partition per month. */
  tickets: (month: string) => `TICKETS#${month}`,
  audit: (day: string) => `AUDIT#${day}`,
};
