import { nowIso } from '../config';
import { HttpError } from '../http';
import { dayOf, daysBetween, endOf, isDay, startOf } from '../lib/dates';
import type { Request } from '../router';

const MAX_DAYS = 366;

/** `from` and `to` (IST days, both included). Default: this month so far. */
export function readRange(req: Request) {
  const today = dayOf(nowIso());
  const from = req.query.from || `${today.slice(0, 8)}01`;
  const to = req.query.to || today;
  if (!isDay(from) || !isDay(to) || from > to) throw new HttpError(400, 'Choose a valid date range.');
  const days = daysBetween(from, to);
  if (days.length > MAX_DAYS) throw new HttpError(400, 'Choose a range of one year or less.');
  return { from, to, days, start: startOf(from), end: endOf(to) };
}
