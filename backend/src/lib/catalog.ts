import { keys } from '../db/keys';
import { db, type Item } from '../db/store';

export type InstrumentType = { id: string; name: string };
/** `checkName`: the full name still has to be confirmed. `hidden`: no longer offered in orders. */
export type CatalogItem = { id: string; typeId: string; name: string; checkName?: boolean; hidden?: boolean };
export type DefectType = { id: string; name: string; hidden?: boolean; position: number };

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export async function catalog() {
  const rows = await db.query({ pk: 'CATALOG' });
  const types = (rows.filter((r) => r.SK.startsWith('TYPE#')) as (Item & InstrumentType)[])
    .map(({ id, name }): InstrumentType => ({ id, name })).sort(byName);
  const instruments = (rows.filter((r) => r.SK.startsWith('ITEM#')) as (Item & CatalogItem)[])
    .map(({ id, typeId, name, checkName, hidden }): CatalogItem => ({ id, typeId, name, checkName: !!checkName, hidden: !!hidden })).sort(byName);
  return { types, instruments };
}

export const typeItem = (type: InstrumentType): Item => ({ ...type, ...keys.type(type.id) });
export const catalogItem = (item: CatalogItem): Item => ({ ...item, ...keys.catalogItem(item.id) });
export const defectTypeItem = (type: DefectType): Item => ({ ...type, ...keys.defectType(type.id) });

export const defectTypes = async () => (await db.query({ pk: 'DEFECTTYPES' }) as (Item & DefectType)[])
  .map(({ id, name, hidden, position }): DefectType => ({ id, name, hidden: !!hidden, position })).sort((a, b) => a.position - b.position);
