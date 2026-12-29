import { nowIso } from '../config.js';
import { keys, lists, pad } from '../db/keys.js';
import { ConditionFailed, db } from '../db/store.js';
import { HttpError } from '../http.js';
import { audit } from './audit.js';
import { dayOf, isDay } from './dates.js';

/**
 * @typedef {object} Order
 * @property {number} no
 * @property {number} quantity
 * @property {string} dueDate
 * @property {number} added Codes added so far.
 * @property {number} completed Instruments received in store.
 * @property {string} createdAt
 * @property {string} createdBy
 */

const FIRST_ORDER = 1001;
export const MAX_QUANTITY = 500;

export const getOrder = async (no) => await db.get(keys.order(no));
export const allOrders = async () => await db.query({ index: 'GSI1', pk: lists.orders, desc: true });

export const publicOrder = ({ no, quantity, dueDate, added, completed, createdAt, createdBy }) =>
  ({ no, quantity, dueDate, added, completed, createdAt, createdBy, status: completed >= quantity ? 'completed' : 'open' });

/** Last number given out; undefined before the first order. */
export const lastOrderNo = async () => (await db.get(keys.counter('ORDER')))?.last;
export const nextOrderNo = async () => (await lastOrderNo() ?? FIRST_ORDER - 1) + 1;

export function readOrderFields(quantity, dueDate) {
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new HttpError(400, `The number of instruments must be from 1 to ${MAX_QUANTITY}.`);
  }
  if (!isDay(dueDate)) throw new HttpError(400, 'Choose the due date.');
  return { quantity, dueDate };
}

export async function createOrder(by, fields) {
  if (fields.dueDate < dayOf(nowIso())) throw new HttpError(400, 'The due date cannot be in the past.');
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await lastOrderNo();
    const no = (last ?? FIRST_ORDER - 1) + 1;
    const order = { no, ...fields, added: 0, completed: 0, createdAt: nowIso(), createdBy: by.name };
    try {
      await db.write(
        { update: keys.counter('ORDER'), set: { last: no }, if: { equals: { last } } },
        { put: { ...order, ...keys.order(no), GSI1PK: lists.orders, GSI1SK: pad(no, 8) }, if: { exists: false } },
        audit(by, 'Order created', { details: `Order ${no}, ${fields.quantity} instruments, due ${fields.dueDate}` }),
      );
      return order;
    } catch (err) {
      if (!(err instanceof ConditionFailed)) throw err; // someone else took this number: use the next one
    }
  }
  throw new HttpError(409, 'Another order is being created. Please try again.');
}
