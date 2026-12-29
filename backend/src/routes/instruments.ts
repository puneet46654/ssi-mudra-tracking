import { clock, nowIso } from '../config';
import { HttpError, ok } from '../http';
import { touch } from '../lib/audit';
import { readCode } from '../lib/code';
import { DAY } from '../lib/dates';
import { correct, doneBetween, getInstrument, onTheLine, ticketsOf, type Ticket } from '../lib/flow';
import { elapsed, getSettings } from '../lib/settings';
import { LAST_STEP, STEPS } from '../lib/steps';
import { requireRole } from '../lib/users';
import type { Handler } from '../router';
import { publicInstrument, publicTicket } from './views';

/** GET /api/instruments?q= — finds instruments by any part of the code or name: everything on the line, and the last year in store. */
export const findInstruments: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const wanted = (req.query.q ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (wanted.length < 2) return ok({ instruments: [] });
  const code = readCode(wanted);
  if (typeof code !== 'string') {
    const exact = await getInstrument(code.key);
    return ok({ instruments: exact ? [publicInstrument(exact)] : [] });
  }
  const [line, done] = await Promise.all([onTheLine(), doneBetween(new Date(clock.now() - 365 * DAY).toISOString(), nowIso())]);
  const found = [...line, ...done.reverse()].filter((i) => i.code.includes(wanted) || i.name.toUpperCase().replace(/[^A-Z0-9]/g, '').includes(wanted));
  return ok({ instruments: found.slice(0, 20).map(publicInstrument), more: Math.max(0, found.length - 20) });
};

/** GET /api/instruments/:code — the full history across the 16 steps. */
export const traceInstrument: Handler = async (req) => {
  await requireRole(req, 'admin', 'manager');
  const code = readCode(req.params.code);
  const instrument = typeof code === 'string' ? undefined : await getInstrument(code.key);
  if (!instrument) throw new HttpError(404, 'No instrument has this code.');
  const [tickets, settings] = await Promise.all([ticketsOf(instrument.code), getSettings()]);
  const show = (t: Ticket) => publicTicket(t, settings);
  const reached = instrument.state === 'done' ? LAST_STEP : instrument.step;
  const steps = STEPS.map((step) => {
    const own = tickets.filter((t) => t.step === step.no);
    const latest = own.at(-1);
    const current = step.no === instrument.step && instrument.state !== 'done';
    const status = step.no > reached ? 'none' as const
      : current ? instrument.state as 'waiting' | 'progress' | 'held'
      : latest?.status === 'completed' ? 'completed' as const : 'none' as const;
    const shown = step.no > reached || (current && instrument.state === 'waiting') ? undefined : latest;
    return { ...step, status, ticket: shown && show(shown), earlier: own.filter((t) => t !== shown).map(show) };
  });
  const sum = (field: 'workedMs' | 'waitedMs') => tickets.reduce((total, t) => total + (show(t)[field] ?? 0), 0);
  const waitingNow = instrument.state === 'waiting' && instrument.startedAt ? elapsed(instrument.since, clock.now(), settings) : 0;
  return ok({
    instrument: publicInstrument(instrument), steps,
    totals: {
      onLineMs: instrument.startedAt ? elapsed(instrument.startedAt, instrument.doneAt ?? clock.now(), settings) : 0,
      workingMs: sum('workedMs'), waitingMs: sum('waitedMs') + waitingNow,
    },
  });
};

/** POST /api/instruments/:code/correct `{ step, reason }` — sends the instrument back; the reason stays in the audit log. */
export const postCorrection: Handler = async (req) => {
  const user = await requireRole(req, 'admin');
  const instrument = await getInstrument(req.params.code!);
  if (!instrument) throw new HttpError(404, 'This instrument was not found.');
  const step = Number(req.body.step);
  if (!Number.isInteger(step) || step < 1 || step > LAST_STEP) throw new HttpError(400, 'Choose the step.');
  const reason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
  if (reason.length < 5 || reason.length > 300) throw new HttpError(400, 'Write the reason for the correction.');
  await correct(user, instrument, step, reason);
  await touch();
  return ok();
};
