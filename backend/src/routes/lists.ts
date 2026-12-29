import { nowIso } from '../config';
import { db } from '../db/store';
import { HttpError, ok } from '../http';
import { audit, touch } from '../lib/audit';
import { catalog, catalogItem, defectTypeItem, defectTypes, typeItem } from '../lib/catalog';
import { dayOf, endOf, startOf } from '../lib/dates';
import { defectsBetween } from '../lib/flow';
import { newId } from '../lib/ids';
import { requireRole } from '../lib/users';
import type { Handler } from '../router';

function readName(value: unknown, taken: string[]): string {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (name.length < 2 || name.length > 80) throw new HttpError(400, 'Enter the name (2 to 80 characters).');
  if (taken.some((other) => other.toLowerCase() === name.toLowerCase())) throw new HttpError(409, `${name} is already in the list.`);
  return name;
}

/** GET /api/catalog — instrument types and instruments for the dropdowns. */
export const getCatalog: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  return ok(await catalog());
};

/** POST /api/catalog/types `{ name }` */
export const postType: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const type = { id: newId(), name: readName(req.body.name, (await catalog()).types.map((t) => t.name)) };
  await db.write({ put: typeItem(type), if: { exists: false } }, audit(by, 'List changed', { details: `Instrument type added: ${type.name}` }));
  await touch();
  return ok({ type }, 201);
};

/** PATCH /api/catalog/types/:id `{ name }` — instruments already in orders keep the old type name. */
export const patchType: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const { types } = await catalog();
  const type = types.find((t) => t.id === req.params.id);
  if (!type) throw new HttpError(404, 'This type was not found.');
  const name = readName(req.body.name, types.filter((t) => t.id !== type.id).map((t) => t.name));
  await db.write({ put: typeItem({ ...type, name }), if: { exists: true } }, audit(by, 'List changed', { details: `Instrument type ${type.name} renamed to ${name}` }));
  await touch();
  return ok({ type: { ...type, name } });
};

/** POST /api/catalog/instruments `{ typeId, name }` */
export const postInstrument: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const { types, instruments } = await catalog();
  const type = types.find((t) => t.id === req.body.typeId);
  if (!type) throw new HttpError(400, 'Choose the instrument type.');
  const item = { id: newId(), typeId: type.id, name: readName(req.body.name, instruments.filter((i) => i.typeId === type.id).map((i) => i.name)) };
  await db.write({ put: catalogItem(item), if: { exists: false } }, audit(by, 'List changed', { details: `Instrument added: ${item.name} (${type.name})` }));
  await touch();
  return ok({ instrument: item }, 201);
};

/** PATCH /api/catalog/instruments/:id `{ name, hidden }` — saving a name also clears "Check name". */
export const patchInstrument: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const { instruments } = await catalog();
  const item = instruments.find((i) => i.id === req.params.id);
  if (!item) throw new HttpError(404, 'This instrument was not found in the list.');
  const name = readName(req.body.name, instruments.filter((i) => i.typeId === item.typeId && i.id !== item.id).map((i) => i.name));
  const hidden = req.body.hidden === true;
  const next = { ...item, name, hidden, checkName: item.checkName && name === item.name };
  await db.write(
    { put: catalogItem(next), if: { exists: true } },
    audit(by, 'List changed', { details: `${item.name}${name === item.name ? '' : ` renamed to ${name}`}${hidden === !!item.hidden ? '' : hidden ? ', hidden' : ', shown again'}` }),
  );
  await touch();
  return ok({ instrument: next });
};

/** GET /api/defect-types — with how often each was used this month. */
export const listDefectTypes: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const today = dayOf(nowIso());
  const [types, defects] = await Promise.all([defectTypes(), defectsBetween(startOf(`${today.slice(0, 8)}01`), endOf(today))]);
  return ok({ types: types.map((t) => ({ ...t, usedThisMonth: defects.filter((d) => d.defectTypeId === t.id).length })) });
};

/** POST /api/defect-types `{ name }` */
export const postDefectType: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const types = await defectTypes();
  const type = { id: newId(), name: readName(req.body.name, types.map((t) => t.name)), position: (types.at(-1)?.position ?? 0) + 1 };
  await db.write({ put: defectTypeItem(type), if: { exists: false } }, audit(by, 'List changed', { details: `Defect type added: ${type.name}` }));
  await touch();
  return ok({ type }, 201);
};

/** PATCH /api/defect-types/:id `{ name, hidden }` */
export const patchDefectType: Handler = async (req) => {
  const by = await requireRole(req, 'admin');
  const types = await defectTypes();
  const type = types.find((t) => t.id === req.params.id);
  if (!type) throw new HttpError(404, 'This defect type was not found.');
  const next = { ...type, name: readName(req.body.name, types.filter((t) => t.id !== type.id).map((t) => t.name)), hidden: req.body.hidden === true };
  if (next.hidden && !types.some((t) => t.id !== type.id && !t.hidden)) throw new HttpError(400, 'At least one defect type must stay visible.');
  await db.write(
    { put: defectTypeItem(next), if: { exists: true } },
    audit(by, 'List changed', { details: `Defect type ${type.name}${next.name === type.name ? '' : ` renamed to ${next.name}`}${next.hidden === !!type.hidden ? '' : next.hidden ? ', hidden' : ', shown again'}` }),
  );
  await touch();
  return ok({ type: next });
};
