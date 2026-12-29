import { nowIso } from '../config';
import { HttpError, ok } from '../http';
import { touch } from '../lib/audit';
import { catalog, defectTypes } from '../lib/catalog';
import { readCode } from '../lib/code';
import { dayOf, endOf, isDay, startOf } from '../lib/dates';
import { addCode, arrive, complete, getInstrument, markDefective, onTheLine, ticketsBetween, type Instrument } from '../lib/flow';
import { allOrders } from '../lib/orders';
import { getSettings } from '../lib/settings';
import { requireRole, type User } from '../lib/users';
import type { Handler, Request } from '../router';
import { readNewCode } from './orders';
import { publicInstrument, publicTicket } from './views';

/** The step in the address; employees only reach the steps they are assigned to. */
async function atStep(req: Request): Promise<{ user: User; step: number }> {
  const user = await requireRole(req, 'employee');
  const step = Number(req.params.step);
  if (!user.steps.includes(step)) throw new HttpError(403, 'This step is not assigned to you.');
  return { user, step };
}

async function scanned(req: Request): Promise<Instrument> {
  const code = readCode(req.body.code);
  if (typeof code === 'string') throw new HttpError(400, code);
  const instrument = await getInstrument(code.key);
  if (!instrument) throw new HttpError(404, `${code.display} is not in any order. Ask the administrator to add it.`);
  return instrument;
}

/** GET /api/steps/:step — waiting instruments, my open tickets, held instruments and today's figures. */
export const viewStep: Handler = async (req) => {
  const { user, step } = await atStep(req);
  const today = dayOf(nowIso());
  const [everything, tickets, types] = await Promise.all([
    Promise.all(user.steps.map((no) => onTheLine(no))),
    ticketsBetween(startOf(today), endOf(today)),
    defectTypes(),
  ]);
  const here = everything[user.steps.indexOf(step)]!;
  const mine = (rows: Instrument[]) => rows.filter((i) => i.state === 'progress' && i.employee === user.username);
  const done = tickets.filter((t) => t.employee === user.username && t.step === step);
  return ok({
    step,
    openByStep: user.steps.map((no, i) => ({ step: no, open: mine(everything[i]!).length })),
    waiting: here.filter((i) => i.state === 'waiting').map(publicInstrument),
    mine: mine(here).map(publicInstrument),
    held: here.filter((i) => i.state === 'held').reverse().map(publicInstrument),
    today: { completed: done.length, averageMs: done.length ? done.reduce((sum, t) => sum + (t.workedMs ?? 0), 0) / done.length : 0 },
    defectTypes: types.filter((t) => !t.hidden).map(({ id, name }) => ({ id, name })),
  });
};

/** Adding codes on the tablet: only at Step 1, and only while the administrator allows it. */
async function atRegistration(req: Request): Promise<User> {
  const { user, step } = await atStep(req);
  if (step !== 1 || !(await getSettings()).codesAtStep1) throw new HttpError(403, 'Only the administrator adds codes.');
  return user;
}

/** GET /api/steps/1/codes — orders that still need codes, and the lists to choose from. */
export const viewRegistration: Handler = async (req) => {
  await atRegistration(req);
  const [orders, { types, instruments }] = await Promise.all([allOrders(), catalog()]);
  return ok({
    orders: orders.filter((o) => o.added < o.quantity).reverse().map(({ no, dueDate, quantity, added }) => ({ no, dueDate, left: quantity - added })),
    types, instruments,
  });
};

/** POST /api/steps/1/codes `{ orderNo, typeId, instrumentId, code }` — adds the instrument and opens its Step 1 ticket. */
export const postRegistration: Handler = async (req) => {
  const user = await atRegistration(req);
  if (!Number.isInteger(req.body.orderNo)) throw new HttpError(400, 'Choose the order.');
  const { code, type, item } = await readNewCode(req.body);
  const instrument = await addCode(user, req.body.orderNo as number, code, type, item);
  await arrive(user, 1, instrument);
  await touch();
  return ok({ display: instrument.display }, 201);
};

/** GET /api/my-work?day= — what the signed-in employee completed on a day, newest first. */
export const myWork: Handler = async (req) => {
  const user = await requireRole(req, 'employee');
  const day = req.query.day || dayOf(nowIso());
  if (!isDay(day)) throw new HttpError(400, 'Choose a valid date.');
  const [all, settings] = await Promise.all([ticketsBetween(startOf(day), endOf(day)), getSettings()]);
  return ok({ day, tickets: all.filter((t) => t.employee === user.username).reverse().map((t) => publicTicket(t, settings)) });
};

/** POST /api/steps/:step/arrive `{ code }` */
export const postArrive: Handler = async (req) => {
  const { user, step } = await atStep(req);
  const instrument = await scanned(req);
  await arrive(user, step, instrument);
  await touch();
  return ok({ display: instrument.display });
};

/** POST /api/steps/:step/complete `{ code }` */
export const postComplete: Handler = async (req) => {
  const { user, step } = await atStep(req);
  const instrument = await scanned(req);
  await complete(user, step, instrument);
  await touch();
  return ok({ display: instrument.display });
};

/** POST /api/steps/:step/defective `{ code, defectTypeId, description }` */
export const postDefective: Handler = async (req) => {
  const { user, step } = await atStep(req);
  const type = (await defectTypes()).find((t) => t.id === req.body.defectTypeId && !t.hidden);
  if (!type) throw new HttpError(400, 'Choose what the defect is.');
  const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
  if (description.length < 3 || description.length > 500) throw new HttpError(400, 'Describe the defect in a few words.');
  const instrument = await scanned(req);
  await markDefective(user, step, instrument, type, description);
  await touch();
  return ok({ display: instrument.display });
};
