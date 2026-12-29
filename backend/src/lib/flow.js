import { nowIso } from '../config.js';
import { keys, lists, pad } from '../db/keys.js';
import { ConditionFailed, db } from '../db/store.js';
import { HttpError } from '../http.js';
import { audit } from './audit.js';
import { newId } from './ids.js';
import { getOrder } from './orders.js';
import { elapsed, getSettings, worked } from './settings.js';
import { LAST_STEP, stepName, STEPS } from './steps.js';

/*
 * The life of an instrument: code added (waiting at Step 1) → Arrived → Completed → waiting at the
 * next step … → Step 16 completed (done). Defective holds it at its step until the defect is closed.
 * Every change is one all-or-nothing write that also adds the audit line.
 */

/** @typedef {'waiting' | 'progress' | 'held' | 'done'} State */

/**
 * @typedef {object} Instrument
 * @property {string} code
 * @property {string} display
 * @property {string} codeDate
 * @property {string} typeName
 * @property {string} name
 * @property {number} orderNo
 * @property {number} step
 * @property {State} state
 * @property {string} since When the present state began.
 * @property {string} createdAt
 * @property {string} createdBy
 * @property {string} [startedAt] Arrived at Step 1.
 * @property {string} [doneAt]
 * @property {string} [employee] Whoever has the instrument now.
 * @property {string} [employeeName]
 * @property {string} [ticket] Sort key of the open ticket.
 * @property {string} [defectId] The defect it is held for.
 * @property {string} [defectName]
 * @property {number} defects Defects found so far.
 */

/**
 * @typedef {object} Ticket
 * @property {string} code
 * @property {string} display
 * @property {string} name
 * @property {number} step
 * @property {Department} department
 * @property {string} employee
 * @property {string} employeeName
 * @property {string} arrivedAt
 * @property {string} [endedAt]
 * @property {'open' | 'completed' | 'defective' | 'cancelled'} status
 * @property {number} [waitedMs] Waiting before Arrived; not known for Step 1.
 * @property {number} [workedMs]
 */

/**
 * @typedef {object} Defect
 * @property {string} id
 * @property {string} code
 * @property {string} display
 * @property {string} name
 * @property {string} typeName
 * @property {number} orderNo
 * @property {string} defectTypeId
 * @property {string} defectName
 * @property {string} description
 * @property {number} step
 * @property {string} foundBy
 * @property {string} foundByName
 * @property {string} foundAt
 * @property {'held' | 'closed'} status
 * @property {string} [solution]
 * @property {string} [closedAt]
 * @property {string} [closedByName]
 */

export const SOLUTIONS = ['Repaired', 'Part replaced', 'No defect found'];

export const getInstrument = async (code) => await db.get(keys.instrument(code));
export const ticketsOf = async (code) => await db.query({ pk: keys.instrument(code).PK, begins: 'TICKET#' });
export const onTheLine = async (step) =>
  await db.query({ index: 'GSI1', pk: lists.line, begins: step ? `${pad(step)}#` : undefined });
export const inOrder = async (no) =>
  await db.query({ index: 'GSI2', pk: lists.orderInstruments(no), desc: true });
export const doneBetween = async (from, to) =>
  await db.query({ index: 'GSI1', pk: lists.done, from, to: `${to}~` });
export const defectsBetween = async (from, to) =>
  await db.query({ index: 'GSI1', pk: lists.defects, from, to: `${to}~` });
export const getDefect = async (id) => await db.get(keys.defect(id));

/** Completed tickets in a time range, across the month partitions. */
export async function ticketsBetween(from, to) {
  const months = [];
  for (let [year, month] = from.split('-').map(Number); `${year}-${pad(month)}` <= to.slice(0, 7);) {
    months.push(`${year}-${pad(month)}`);
    if (++month > 12) { month = 1; year++; }
  }
  const pages = await Promise.all(months.map((m) => db.query({ index: 'GSI1', pk: lists.tickets(m), from, to: `${to}~` })));
  return pages.flat();
}

const lineKey = (step, state, since, code) =>
  ({ GSI1PK: lists.line, GSI1SK: `${pad(step)}#${state}#${since}#${code}` });

/** Runs a change that depends on the state just read; a clash means someone else was faster. */
async function commit(writes, clash = 'This instrument was just changed by someone else. Check the list again.') {
  try { await db.write(...writes); } catch (err) {
    if (err instanceof ConditionFailed) throw new HttpError(409, clash);
    throw err;
  }
}

const unchanged = ({ step, state, since }) => ({ equals: { step, state, since } });
const where = (i) => (i.state === 'done' ? 'already received in store' : `at Step ${i.step}, ${stepName(i.step)}`);

/** Adds the code of one instrument to an order; it then waits at Step 1. */
export async function addCode(by, orderNo, code, type, item) {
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
    const instrument = {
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
export async function removeCode(by, instrument) {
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
export async function arrive(by, step, instrument) {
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
  const ticket = {
    code: instrument.code, display: instrument.display, name: instrument.name, step, department: STEPS[step - 1].department,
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

function assertMine(by, step, instrument) {
  if (instrument.state !== 'progress' || instrument.step !== step || !instrument.ticket) {
    throw new HttpError(409, `This ticket is not open any more. The instrument is ${where(instrument)}.`);
  }
  if (instrument.employee !== by.username) throw new HttpError(403, `This ticket belongs to ${instrument.employeeName}.`);
  return instrument.ticket;
}

/** Completed: closes the ticket and passes the instrument to the next step, or to the store after Step 16. */
export async function complete(by, step, instrument) {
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
export async function markDefective(by, step, instrument, type, description) {
  const ticket = assertMine(by, step, instrument);
  const settings = await getSettings();
  const now = nowIso();
  const defect = {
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
export async function closeDefect(by, defect, solution) {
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
export async function correct(by, instrument, step, reason) {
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
