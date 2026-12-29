import { keys } from '../db/keys.js';
import { db } from '../db/store.js';

/**
 * @typedef {object} InstrumentType
 * @property {string} id
 * @property {string} name
 */

/**
 * `checkName`: the full name still has to be confirmed. `hidden`: no longer offered in orders.
 *
 * @typedef {object} CatalogItem
 * @property {string} id
 * @property {string} typeId
 * @property {string} name
 * @property {boolean} [checkName]
 * @property {boolean} [hidden]
 */

/**
 * @typedef {object} DefectType
 * @property {string} id
 * @property {string} name
 * @property {boolean} [hidden]
 * @property {number} position
 */

const byName = (a, b) => a.name.localeCompare(b.name);

export async function catalog() {
  const rows = await db.query({ pk: 'CATALOG' });
  const types = rows.filter((r) => r.SK.startsWith('TYPE#'))
    .map(({ id, name }) => ({ id, name })).sort(byName);
  const instruments = rows.filter((r) => r.SK.startsWith('ITEM#'))
    .map(({ id, typeId, name, checkName, hidden }) => ({ id, typeId, name, checkName: !!checkName, hidden: !!hidden })).sort(byName);
  return { types, instruments };
}

export const typeItem = (type) => ({ ...type, ...keys.type(type.id) });
export const catalogItem = (item) => ({ ...item, ...keys.catalogItem(item.id) });
export const defectTypeItem = (type) => ({ ...type, ...keys.defectType(type.id) });

export const defectTypes = async () => (await db.query({ pk: 'DEFECTTYPES' }))
  .map(({ id, name, hidden, position }) => ({ id, name, hidden: !!hidden, position })).sort((a, b) => a.position - b.position);
