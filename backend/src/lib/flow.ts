import { nowIso } from '../config';
import { keys, lists, pad } from '../db/keys';
import { ConditionFailed, db, type Item, type Write } from '../db/store';
import { HttpError } from '../http';
import { audit } from './audit';
import type { CatalogItem, DefectType, InstrumentType } from './catalog';
import type { Code } from './code';
import { newId } from './ids';
import { getOrder } from './orders';
import { elapsed, getSettings, worked } from './settings';
import { LAST_STEP, stepName, STEPS, type Department } from './steps';
import type { User } from './users';

/*
 * The life of an instrument: code added (waiting at Step 1) → Arrived → Completed → waiting at the
 * next step … → Step 16 completed (done). Defective holds it at its step until the defect is closed.
 * Every change is one all-or-nothing write that also adds the audit line.
 */

export type State = 'waiting' | 'progress' | 'held' | 'done';

export type Instrument = {
  code: string;
  display: string;
  codeDate: string;
  typeName: string;
  name: string;
  orderNo: number;
  step: number;
  state: State;
  /** When the present state began. */
  since: string;
  createdAt: string;
  createdBy: string;
  /** Arrived at Step 1. */
  startedAt?: string;
  doneAt?: string;
  /** Whoever has the instrument now. */
  employee?: string;
  employeeName?: string;
  /** Sort key of the open ticket. */
  ticket?: string;
  /** The defect it is held for. */
  defectId?: string;
  defectName?: string;
  /** Defects found so far. */
  defects: number;
};

export type Ticket = {
  code: string;
  display: string;
  name: string;
  step: number;
  department: Department;
  employee: string;
  employeeName: string;
  arrivedAt: string;
  endedAt?: string;
  status: 'open' | 'completed' | 'defective' | 'cancelled';
  /** Waiting before Arrived; not known for Step 1. */
  waitedMs?: number;
  workedMs?: number;
};

export type Defect = {
  id: string;
  code: string;
  display: string;
  name: string;
  typeName: string;
  orderNo: number;
  defectTypeId: string;
  defectName: string;
  description: string;
  step: number;
  foundBy: string;
  foundByName: string;
  foundAt: string;
  status: 'held' | 'closed';
  solution?: string;
  closedAt?: string;
  closedByName?: string;
};

export const SOLUTIONS = ['Repaired', 'Part replaced', 'No defect found'];

export const getInstrument = async (code: string) => await db.get(keys.instrument(code)) as (Item & Instrument) | undefined;
export const ticketsOf = async (code: string) => await db.query({ pk: keys.instrument(code).PK, begins: 'TICKET#' }) as (Item & Ticket)[];
export const onTheLine = async (step?: number) =>
  await db.query({ index: 'GSI1', pk: lists.line, begins: step ? `${pad(step)}#` : undefined }) as (Item & Instrument)[];
export const inOrder = async (no: number) =>
  await db.query({ index: 'GSI2', pk: lists.orderInstruments(no), desc: true }) as (Item & Instrument)[];
export const doneBetween = async (from: string, to: string) =>
  await db.query({ index: 'GSI1', pk: lists.done, from, to: `${to}~` }) as (Item & Instrument)[];
export const defectsBetween = async (from: string, to: string) =>
  await db.query({ index: 'GSI1', pk: lists.defects, from, to: `${to}~` }) as (Item & Defect)[];
export const getDefect = async (id: string) => await db.get(keys.defect(id)) as (Item & Defect) | undefined;

/** Completed tickets in a time range, across the month partitions. */
export async function ticketsBetween(from: string, to: string): Promise<(Item & Ticket)[]> {
  const months: string[] = [];
  for (let [year, month] = from.split('-').map(Number) as [number, number]; `${year}-${pad(month)}` <= to.slice(0, 7);) {
    months.push(`${year}-${pad(month)}`);
    if (++month > 12) { month = 1; year++; }
  }
  const pages = await Promise.all(months.map((m) => db.query({ index: 'GSI1', pk: lists.tickets(m), from, to: `${to}~` })));
  return pages.flat() as (Item & Ticket)[];
}

const lineKey = (step: number, state: State, since: string, code: string) =>
  ({ GSI1PK: lists.line, GSI1SK: `${pad(step)}#${state}#${since}#${code}` });

/** Runs a change that depends on the state just read; a clash means someone else was faster. */
async function commit(writes: Write[], clash = 'This instrument was just changed by someone else. Check the list again.') {
  try { await db.write(...writes); } catch (err) {
    if (err instanceof ConditionFailed) throw new HttpError(409, clash);
    throw err;
  }
}

const unchanged = ({ step, state, since }: Instrument) => ({ equals: { step, state, since } });
const where = (i: Instrument) => (i.state === 'done' ? 'already received in store' : `at Step ${i.step}, ${stepName(i.step)}`);

/** Adds the code of one instrument to an order; it then waits at Step 1. */
export async function addCode(by: User, orderNo: number, code: Code, type: InstrumentType, item: CatalogItem): Promise<Instrument> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const order = await getOrder(orderNo);
    if (!order) throw new HttpError(404, 'This order was not found.');
    const existing = await getInstrument(code.key);
    if (existing) {
      throw new HttpError(409, existing.orderNo === orderNo
        ? 'This code is already in this order. Check the last 4 numbers.'
        : `This code is already in Order ${existing.orderNo}.`);
    }
    if (order.added >= order.quantity) throw new HttpError(409, 'Every instrument in this order already has a code.');

    const now = nowIso();
    const instrument: Instrument = {
      code: code.key, display: code.display, codeDate: code.date, typeName: type.name, name: item.name, orderNo,
      step: 1, state: 'waiting', since: now, createdAt: now, createdBy: by.name, defects: 0,
    };
    try {
      await db.write(
        {
          put: {
            ...instrument, ...keys.instrument(code.key), ...lineKey(1, 'waiting', now, code.key),
            GSI2PK: lists.orderInstruments(orderNo), GSI2SK: `${now}#${code.key}`,
          },
          if: { exists: false },
        },
        { update: keys.order(orderNo), add: { added: 1 }, if: { equals: { added: order.added, quantity: order.quantity } } },
        audit(by, 'Code added', { code: code.display, details: `Order ${orderNo}, ${item.name}` }),
      );
      return instrument;
    } catch (err) {
      if (!(err instanceof ConditionFailed)) throw err; // the order moved on: read it again
    }
  }
  throw new HttpError(409, 'This order is busy. Please try again.');
}

/** Removes a wrongly entered code. Only before work has started. */
export async function removeCode(by: User, instrument: Instrument): Promise<void> {
  if (instrument.step !== 1 || instrument.state !== 'waiting' || (await ticketsOf(instrument.code)).length) {
    throw new HttpError(409, 'Work on this instrument has started, so its code cannot be removed.');
  }
  await commit([
    { delete: keys.instrument(instrument.code), if: unchanged(instrument) },
    { update: keys.order(instrument.orderNo), add: { added: -1 }, if: { exists: true } },
    audit(by, 'Code removed', { code: instrument.display, details: `Order ${instrument.orderNo}, ${instrument.name}` }),
  ]);
}

/** Arrived: opens a ticket in the employee's name. */
export async function arrive(by: User, step: number, instrument: Instrument): Promise<void> {
  if (instrument.step !== step || instrument.state === 'done') {
    throw new HttpError(409, `${instrument.display} is not waiting here. It is ${where(instrument)}.`);
  }
  if (instrument.state === 'progress') {
    throw new HttpError(409, instrument.employee === by.username ? 'You already have this instrument.' : `${instrument.employeeName} already has this instrument.`);
  }
  if (instrument.state === 'held') throw new HttpError(409, `This instrument is held: ${instrument.defectName}. The administrator must close the defect first.`);

  const settings = await getSettings();
  const now = nowIso();
  const key = keys.ticket(instrument.code, step, now);
  const first = step === 1 && !instrument.startedAt;
  const ticket: Ticket = {
    code: instrument.code, display: instrument.display, name: instrument.name, step, department: STEPS[step - 1]!.department,
    employee: by.username, employeeName: by.name, arrivedAt: now, status: 'open',
    waitedMs: first ? undefined : elapsed(instrument.since, now, settings),
  };
  await commit([
    {
      update: keys.instrument(instrument.code), if: unchanged(instrument),
      set: {
        state: 'progress', since: now, employee: by.username, employeeName: by.name, ticket: key.SK,
        startedAt: instrument.startedAt ?? now, ...lineKey(step, 'progress', now, instrument.code),
      },
    },
    { put: { ...ticket, ...key }, if: { exists: false } },
    audit(by, 'Arrived', { code: instrument.display, step }),
  ]);
}

function assertMine(by: User, step: number, instrument: Instrument): string {
  if (instrument.state !== 'progress' || instrument.step !== step || !instrument.ticket) {
    throw new HttpError(409, `This ticket is not open any more. The instrument is ${where(instrument)}.`);
  }
  if (instrument.employee !== by.username) throw new HttpError(403, `This ticket belongs to ${instrument.employeeName}.`);
  return instrument.ticket;
}

/** Completed: closes the ticket and passes the instrument to the next step, or to the store after Step 16. */
export async function complete(by: User, step: number, instrument: Instrument): Promise<void> {
  const ticket = assertMine(by, step, instrument);
  const settings = await getSettings();
  const now = nowIso();
  const last = step === LAST_STEP;
  await commit([
    {
      update: keys.instrument(instrument.code), if: unchanged(instrument),
      set: last
        ? { state: 'done', since: now, doneAt: now, GSI1PK: lists.done, GSI1SK: `${now}#${instrument.code}` }
        : { state: 'waiting', since: now, step: step + 1, ...lineKey(step + 1, 'waiting', now, instrument.code) },
      remove: ['employee', 'employeeName', 'ticket'],
    },
    {
      update: { PK: keys.instrument(instrument.code).PK, SK: ticket }, if: { equals: { status: 'open' } },
      set: {
        status: 'completed', endedAt: now, workedMs: worked(instrument.since, now, settings),
        GSI1PK: lists.tickets(now.slice(0, 7)), GSI1SK: `${now}#${instrument.code}#${pad(step)}`,
      },
    },
    ...(last ? [{ update: keys.order(instrument.orderNo), add: { completed: 1 }, if: { exists: true } }] : []),
    audit(by, 'Completed', { code: instrument.display, step }),
  ]);
}

/** Defective: ends the ticket and holds the instrument at this step. */
export async function markDefective(by: User, step: number, instrument: Instrument, type: DefectType, description: string): Promise<Defect> {
  const ticket = assertMine(by, step, instrument);
  const settings = await getSettings();
  const now = nowIso();
  const defect: Defect = {
    id: newId(), code: instrument.code, display: instrument.display, name: instrument.name, typeName: instrument.typeName,
    orderNo: instrument.orderNo, defectTypeId: type.id, defectName: type.name, description, step,
    foundBy: by.username, foundByName: by.name, foundAt: now, status: 'held',
  };
  await commit([
    {
      update: keys.instrument(instrument.code), if: unchanged(instrument), add: { defects: 1 },
      set: { state: 'held', since: now, defectId: defect.id, defectName: type.name, ...lineKey(step, 'held', now, instrument.code) },
      remove: ['employee', 'employeeName', 'ticket'],
    },
    {
      update: { PK: keys.instrument(instrument.code).PK, SK: ticket }, if: { equals: { status: 'open' } },
      set: { status: 'defective', endedAt: now, workedMs: worked(instrument.since, now, settings) },
    },
    { put: { ...defect, ...keys.defect(defect.id), GSI1PK: lists.defects, GSI1SK: `${now}#${defect.id}` }, if: { exists: false } },
    audit(by, 'Defective', { code: instrument.display, step, details: type.name }),
  ]);
  return defect;
}

/** Closes a defect; the instrument waits again at the step where it was held. */
export async function closeDefect(by: User, defect: Defect, solution: string): Promise<void> {
  const instrument = await getInstrument(defect.code);
  if (defect.status !== 'held' || !instrument || instrument.defectId !== defect.id) throw new HttpError(409, 'This defect is already closed.');
  const now = nowIso();
  await commit([
    { update: keys.defect(defect.id), if: { equals: { status: 'held' } }, set: { status: 'closed', solution, closedAt: now, closedByName: by.name } },
    {
      update: keys.instrument(instrument.code), if: unchanged(instrument),
      set: { state: 'waiting', since: now, ...lineKey(instrument.step, 'waiting', now, instrument.code) }, remove: ['defectId', 'defectName'],
    },
    audit(by, 'Defect closed', { code: defect.display, step: defect.step, details: `${defect.defectName}: ${solution}` }),
  ], 'This defect was just closed by someone else.');
}

/** Correction by the administrator: the instrument waits again at an earlier step (or at its present one, to release an open ticket). */
export async function correct(by: User, instrument: Instrument, step: number, reason: string): Promise<void> {
  if (instrument.state === 'held') throw new HttpError(409, 'Close the defect first.');
  if (step > instrument.step) throw new HttpError(400, 'An instrument can only be sent back, not forward.');
  if (step === instrument.step && instrument.state === 'waiting') throw new HttpError(400, 'The instrument is already waiting at this step.');
  const now = nowIso();
  const wasDone = instrument.state === 'done';
  await commit([
    {
      update: keys.instrument(instrument.code), if: unchanged(instrument),
      set: { state: 'waiting', since: now, step, ...lineKey(step, 'waiting', now, instrument.code) },
      remove: ['employee', 'employeeName', 'ticket', 'doneAt'],
    },
    ...(instrument.ticket ? [{
      update: { PK: keys.instrument(instrument.code).PK, SK: instrument.ticket }, if: { equals: { status: 'open' } }, set: { status: 'cancelled', endedAt: now },
    }] : []),
    ...(wasDone ? [{ update: keys.order(instrument.orderNo), add: { completed: -1 }, if: { exists: true } }] : []),
    audit(by, 'Corrected', { code: instrument.display, step, details: `From Step ${instrument.step} to Step ${step}. Reason: ${reason}` }),
  ]);
}
