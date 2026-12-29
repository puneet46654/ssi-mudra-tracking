import { keys } from '../db/keys.js';
import { db } from '../db/store.js';
import { HttpError } from '../http.js';
import { DAY, dayOf, startOf, addDays } from './dates.js';

/**
 * Hours in which time counts, in Indian time. An end before the start means the shift runs past midnight.
 *
 * @typedef {object} WorkHours
 * @property {string} start
 * @property {string} end
 * @property {number[]} days 0 = Sunday
 */

/**
 * A break of every day, in Indian time: no time counts in it.
 *
 * @typedef {object} Break
 * @property {string} start
 * @property {string} end
 */

/**
 * @typedef {object} Settings
 * @property {number} waitLimitMinutes "Waiting too long" on the dashboard.
 * @property {WorkHours | null} workHours null: every hour of every day counts.
 * @property {Break[]} breaks In the order of the day, never overlapping.
 * @property {boolean} codesAtStep1 Employees of Step 1 may add the code themselves; the administrator always can.
 */

export const DEFAULTS = {
  waitLimitMinutes: 90, workHours: null, codesAtStep1: false,
  breaks: [{ start: '10:00', end: '10:15' }, { start: '12:30', end: '13:20' }, { start: '15:00', end: '15:15' }],
};

export async function getSettings() {
  const row = await db.get(keys.settings());
  return {
    waitLimitMinutes: row?.waitLimitMinutes ?? DEFAULTS.waitLimitMinutes,
    workHours: row?.workHours ? { start: row.workHours.start, end: row.workHours.end, days: row.workHours.days } : null,
    breaks: row?.breaks ? row.breaks.map(({ start, end }) => ({ start, end })) : DEFAULTS.breaks,
    codesAtStep1: row?.codesAtStep1 ?? DEFAULTS.codesAtStep1,
  };
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function readSettings(body) {
  const { waitLimitMinutes, workHours, breaks, codesAtStep1 } = body;
  if (typeof waitLimitMinutes !== 'number' || !Number.isInteger(waitLimitMinutes) || waitLimitMinutes < 5 || waitLimitMinutes > 10_080) {
    throw new HttpError(400, 'The waiting limit must be from 5 minutes to 7 days.');
  }
  let hours = null;
  if (workHours) {
    const { start, end, days } = workHours;
    if (typeof start !== 'string' || typeof end !== 'string' || !TIME.test(start) || !TIME.test(end) || start === end) throw new HttpError(400, 'Enter when work starts and ends.');
    const list = Array.isArray(days) ? [...new Set(days)] : [];
    if (!list.length || !list.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) throw new HttpError(400, 'Choose the working days.');
    hours = { start, end, days: list.sort((a, b) => a - b) };
  }
  if (!Array.isArray(breaks) || breaks.length > 8) throw new HttpError(400, 'Enter up to 8 breaks.');
  const pauses = breaks.map((b) => {
    const { start, end } = (b ?? {});
    if (typeof start !== 'string' || typeof end !== 'string' || !TIME.test(start) || !TIME.test(end)) throw new HttpError(400, 'Enter when each break starts and ends.');
    if (start >= end) throw new HttpError(400, `The break at ${start} must end after it starts.`);
    return { start, end };
  }).sort((a, b) => (a.start < b.start ? -1 : 1));
  if (pauses.some((b, i) => i > 0 && b.start < pauses[i - 1].end)) throw new HttpError(400, 'Two breaks are at the same time.');
  return { waitLimitMinutes, workHours: hours, breaks: pauses, codesAtStep1: codesAtStep1 === true };
}

const offset = (time) => (Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) * 60_000;
const ms = (at) => new Date(at).getTime();

/** Time from one moment to another, counting only the work hours and leaving the breaks out. */
export function elapsed(from, to, { workHours, breaks }) {
  const [start, end] = [ms(from), ms(to)];
  if (end <= start) return 0;
  let total = inHours(start, end, workHours);
  if (breaks.length) for (let day = dayOf(start); day <= dayOf(end); day = addDays(day, 1)) {
    const midnight = ms(startOf(day));
    for (const pause of breaks) total -= inHours(Math.max(start, midnight + offset(pause.start)), Math.min(end, midnight + offset(pause.end)), workHours);
  }
  return total;
}

/** The break going on at this moment. */
export function breakAt(at, breaks) {
  const passed = at - ms(startOf(dayOf(at)));
  return breaks.find((b) => passed >= offset(b.start) && passed < offset(b.end));
}

function inHours(start, end, hours) {
  if (!hours || end <= start) return Math.max(0, end - start);
  const open = offset(hours.start);
  const length = (offset(hours.end) - open + DAY) % DAY;
  let total = 0;
  // From the day before, for a shift that began then and runs past midnight.
  for (let day = addDays(dayOf(start), -1); day <= dayOf(end); day = addDays(day, 1)) {
    if (!hours.days.includes(new Date(`${day}T00:00:00Z`).getUTCDay())) continue;
    const opens = ms(startOf(day)) + open;
    total += Math.max(0, Math.min(end, opens + length) - Math.max(start, opens));
  }
  return total;
}

/** Work on a ticket. One done completely in a break or outside the work hours (overtime) counts in full. */
export const worked = (from, to, counting) =>
  elapsed(from, to, counting) || Math.max(0, ms(to) - ms(from));
