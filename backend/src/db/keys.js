/** Key builders. Keep in step with docs/data-model.md. */
export const pad = (n, size = 2) => String(n).padStart(size, '0');

export const keys = {
  user: (username) => ({ PK: `USER#${username.trim().toLowerCase()}`, SK: 'META' }),
  order: (no) => ({ PK: `ORDER#${no}`, SK: 'META' }),
  instrument: (code) => ({ PK: `INST#${code}`, SK: 'META' }),
  ticket: (code, step, arrivedAt) => ({ PK: `INST#${code}`, SK: `TICKET#${pad(step)}#${arrivedAt}` }),
  defect: (id) => ({ PK: `DEFECT#${id}`, SK: 'META' }),
  type: (id) => ({ PK: 'CATALOG', SK: `TYPE#${id}` }),
  catalogItem: (id) => ({ PK: 'CATALOG', SK: `ITEM#${id}` }),
  defectType: (id) => ({ PK: 'DEFECTTYPES', SK: `TYPE#${id}` }),
  counter: (name) => ({ PK: `COUNTER#${name}`, SK: 'META' }),
  settings: () => ({ PK: 'SETTINGS', SK: 'GLOBAL' }),
  realtime: () => ({ PK: 'REALTIME', SK: 'GLOBAL' }),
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
  orderInstruments: (no) => `ORDER#${no}`,
  /** Completed tickets, one partition per month. */
  tickets: (month) => `TICKETS#${month}`,
  audit: (day) => `AUDIT#${day}`,
};
