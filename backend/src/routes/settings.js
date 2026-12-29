import { keys } from '../db/keys.js';
import { ConditionFailed, db } from '../db/store.js';
import { HttpError, ok } from '../http.js';
import { audit, touch } from '../lib/audit.js';
import { lastOrderNo, nextOrderNo } from '../lib/orders.js';
import { getSettings, readSettings } from '../lib/settings.js';
import { requireRole } from '../lib/users.js';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const words = (s) => [
  `waiting limit ${s.waitLimitMinutes} min`,
  s.workHours ? `work hours ${s.workHours.start} to ${s.workHours.end}, ${s.workHours.days.map((d) => DAYS[d]).join(' ')}` : 'all hours count',
  s.breaks.length ? `breaks ${s.breaks.map((b) => `${b.start} to ${b.end}`).join(', ')}` : 'no breaks',
  s.codesAtStep1 ? 'codes also at Step 1' : 'codes only by the administrator',
];

/** GET /api/settings */
export const viewSettings = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const [settings, next] = await Promise.all([getSettings(), nextOrderNo()]);
  return ok({ settings, nextOrderNo: next });
};

/** PATCH /api/settings `{ waitLimitMinutes, workHours, breaks, codesAtStep1, nextOrderNo }` — for everything recorded from now on. */
export const patchSettings = async (req) => {
  const by = await requireRole(req, 'admin');
  const settings = readSettings(req.body);
  const [before, last, next] = await Promise.all([getSettings(), lastOrderNo(), nextOrderNo()]);
  const wanted = req.body.nextOrderNo;
  if (typeof wanted !== 'number' || !Number.isInteger(wanted) || wanted < 1 || wanted > 9_999_999) throw new HttpError(400, 'Enter the next order number.');
  // Going back could reuse a number, which is only safe while no order exists.
  if (wanted < next && last !== undefined) throw new HttpError(400, `The next order number cannot be smaller than ${next}.`);

  const old = words(before);
  const changes = words(settings).filter((text) => !old.includes(text));
  if (wanted !== next) changes.push(`next order ${wanted}`);
  if (changes.length) {
    try {
      await db.write(
        { put: { ...settings, ...keys.settings() } },
        ...(wanted !== next ? [{ update: keys.counter('ORDER'), set: { last: wanted - 1 }, if: { equals: { last } } }] : []),
        audit(by, 'Settings changed', { details: changes.join('; ') }),
      );
    } catch (err) {
      if (err instanceof ConditionFailed) throw new HttpError(409, 'An order was created just now. Please try again.');
      throw err;
    }
    await touch();
  }
  return ok({ settings, nextOrderNo: wanted });
};
