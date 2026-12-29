import { keys } from '../db/keys';
import { ConditionFailed, db } from '../db/store';
import { HttpError, ok } from '../http';
import { audit, touch } from '../lib/audit';
import { catalog } from '../lib/catalog';
import { readCode } from '../lib/code';
import { addCode, getInstrument, inOrder, removeCode } from '../lib/flow';
import { allOrders, createOrder, getOrder, nextOrderNo, publicOrder, readOrderFields } from '../lib/orders';
import { requireRole } from '../lib/users';
import type { Handler, Request } from '../router';
import { publicInstrument } from './views';

async function orderOf(req: Request) {
  const order = /^\d{1,8}$/.test(req.params.no!) ? await getOrder(Number(req.params.no)) : undefined;
  if (!order) throw new HttpError(404, 'This order was not found.');
  return order;
}

/** GET /api/orders — newest first, with the next free number. */
export const listOrders: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const [orders, next] = await Promise.all([allOrders(), nextOrderNo()]);
  return ok({ orders: orders.map(publicOrder), nextNo: next });
};

/** POST /api/orders `{ quantity, dueDate }` */
export const postOrder: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const order = await createOrder(user, readOrderFields(req.body.quantity, req.body.dueDate));
  await touch();
  return ok({ order: publicOrder(order) }, 201);
};

/** GET /api/orders/:no — the order and its instruments, newest first. */
export const viewOrder: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const order = await orderOf(req);
  return ok({ order: publicOrder(order), instruments: (await inOrder(order.no)).map(publicInstrument) });
};

/** PATCH /api/orders/:no `{ quantity, dueDate }` */
export const patchOrder: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const order = await orderOf(req);
  const fields = readOrderFields(req.body.quantity, req.body.dueDate);
  if (fields.quantity < order.added) throw new HttpError(400, `${order.added} codes are already added, so the number cannot be smaller.`);
  try {
    await db.write(
      { update: keys.order(order.no), set: fields, if: { equals: { added: order.added } } },
      audit(user, 'Order changed', { details: `Order ${order.no}: ${fields.quantity} instruments, due ${fields.dueDate}` }),
    );
  } catch (err) {
    if (err instanceof ConditionFailed) throw new HttpError(409, 'A code was added just now. Please try again.');
    throw err;
  }
  await touch();
  return ok({ order: publicOrder({ ...order, ...fields }) });
};

/** DELETE /api/orders/:no — only while the order has no codes. */
export const deleteOrder: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const order = await orderOf(req);
  try {
    await db.write({ delete: keys.order(order.no), if: { equals: { added: 0 } } }, audit(user, 'Order deleted', { details: `Order ${order.no}` }));
  } catch (err) {
    if (err instanceof ConditionFailed) throw new HttpError(409, 'This order has codes, so it cannot be deleted.');
    throw err;
  }
  await touch();
  return ok();
};

/** The type, the instrument and the code of a new instrument. */
export async function readNewCode(body: Record<string, unknown>) {
  const { types, instruments } = await catalog();
  const type = types.find((t) => t.id === body.typeId);
  if (!type) throw new HttpError(400, 'Choose the instrument type first.');
  const item = instruments.find((i) => i.id === body.instrumentId && i.typeId === type.id && !i.hidden);
  if (!item) throw new HttpError(400, 'Choose the instrument.');
  const code = readCode(body.code);
  if (typeof code === 'string') throw new HttpError(400, code);
  return { code, type, item };
}

/** POST /api/orders/:no/codes `{ typeId, instrumentId, code }` */
export const postCode: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const order = await orderOf(req);
  const { code, type, item } = await readNewCode(req.body);
  const instrument = await addCode(user, order.no, code, type, item);
  await touch();
  return ok({ instrument: publicInstrument(instrument) }, 201);
};

/** DELETE /api/instruments/:code — removes a wrong code before work starts. */
export const deleteCode: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const instrument = await getInstrument(req.params.code!);
  if (!instrument) throw new HttpError(404, 'This instrument was not found.');
  await removeCode(user, instrument);
  await touch();
  return ok();
};
