import { nowIso } from '../config';
import { keys, lists, pad } from '../db/keys';
import { ConditionFailed, db, type Item } from '../db/store';
import { HttpError } from '../http';
import { audit } from './audit';
import { dayOf, isDay } from './dates';
import type { User } from './users';

export type Order = {
  no: number;
  quantity: number;
  dueDate: string;
  /** Codes added so far. */
  added: number;
  /** Instruments received in store. */
  completed: number;
  createdAt: string;
  createdBy: string;
};

const FIRST_ORDER = 1001;
export const MAX_QUANTITY = 500;

export const getOrder = async (no: number) => await db.get(keys.order(no)) as (Item & Order) | undefined;
export const allOrders = async () => await db.query({ index: 'GSI1', pk: lists.orders, desc: true }) as (Item & Order)[];

export const publicOrder = ({ no, quantity, dueDate, added, completed, createdAt, createdBy }: Order) =>
  ({ no, quantity, dueDate, added, completed, createdAt, createdBy, status: completed >= quantity ? 'completed' as const : 'open' as const });

/** Last number given out; undefined before the first order. */
export const lastOrderNo = async (): Promise<number | undefined> => (await db.get(keys.counter('ORDER')))?.last;
export const nextOrderNo = async () => (await lastOrderNo() ?? FIRST_ORDER - 1) + 1;

export function readOrderFields(quantity: unknown, dueDate: unknown) {
  if (typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    throw new HttpError(400, `The number of instruments must be from 1 to ${MAX_QUANTITY}.`);
  }
  if (!isDay(dueDate)) throw new HttpError(400, 'Choose the due date.');
  return { quantity, dueDate };
}

export async function createOrder(by: User, fields: { quantity: number; dueDate: string }): Promise<Order> {
  if (fields.dueDate < dayOf(nowIso())) throw new HttpError(400, 'The due date cannot be in the past.');
  for (let attempt = 0; attempt < 5; attempt++) {
    const last = await lastOrderNo();
    const no = (last ?? FIRST_ORDER - 1) + 1;
    const order: Order = { no, ...fields, added: 0, completed: 0, createdAt: nowIso(), createdBy: by.name };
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
