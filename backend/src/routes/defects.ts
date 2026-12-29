import { nowIso } from '../config';
import { HttpError, ok } from '../http';
import { touch } from '../lib/audit';
import { closeDefect, defectsBetween, getDefect, onTheLine, SOLUTIONS, ticketsOf } from '../lib/flow';
import { requireRole } from '../lib/users';
import type { Handler } from '../router';
import { readRange } from './range';
import { publicDefect } from './views';

/** GET /api/defects?from=&to= — defects found in the range plus everything held now, newest first. */
export const listDefects: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const range = readRange(req);
  const [found, line] = await Promise.all([defectsBetween(range.start, range.end), onTheLine()]);
  const known = new Set(found.map((d) => d.id));
  const older = await Promise.all(line.filter((i) => i.state === 'held' && i.defectId && !known.has(i.defectId)).map((i) => getDefect(i.defectId!)));
  const defects = [...found, ...older.filter((d) => d !== undefined)].sort((a, b) => (a.foundAt < b.foundAt ? 1 : -1));
  return ok({ from: range.from, to: range.to, defects: defects.map(publicDefect) });
};

/** GET /api/defects/:id — with the people who worked on the instrument before. */
export const viewDefect: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const defect = await getDefect(req.params.id!);
  if (!defect) throw new HttpError(404, 'This defect was not found.');
  const before = (await ticketsOf(defect.code)).filter((t) => t.status === 'completed' && t.arrivedAt < defect.foundAt);
  return ok({ defect: publicDefect(defect), workedBefore: before.map((t) => ({ step: t.step, employeeName: t.employeeName })) });
};

/** POST /api/defects/:id/close `{ solution }` */
export const postCloseDefect: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const defect = await getDefect(req.params.id!);
  if (!defect) throw new HttpError(404, 'This defect was not found.');
  const { solution } = req.body;
  if (typeof solution !== 'string' || !SOLUTIONS.includes(solution)) throw new HttpError(400, 'Choose how the defect was solved.');
  await closeDefect(user, defect, solution);
  await touch();
  return ok({ closedAt: nowIso() });
};
