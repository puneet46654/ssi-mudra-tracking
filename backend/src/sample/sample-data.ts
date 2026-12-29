import { clock, nowIso } from '../config';
import { MemoryStore } from '../db/memory-store';
import { db, useStore, type Item } from '../db/store';
import { catalog, defectTypes } from '../lib/catalog';
import { readCode, type Code } from '../lib/code';
import { addDays, DAY, dayOf } from '../lib/dates';
import { addCode, arrive, closeDefect, complete, getInstrument, markDefective, SOLUTIONS, type Instrument } from '../lib/flow';
import { createOrder, type Order } from '../lib/orders';
import { hashPassword } from '../lib/passwords';
import { addStarterLists } from '../lib/starter-lists';
import { LAST_STEP, type Department } from '../lib/steps';
import { userItem, type Role, type User } from '../lib/users';

/**
 * Sample data for local use and for trying the screens: made-up employees, orders and two weeks of
 * work, produced by the real rules in lib/flow.ts with the clock turned back. Never used on AWS.
 */
export const SAMPLE_PASSWORD = 'Mudra-Local-1';

export const SAMPLE_USERS: [username: string, name: string, role: Role, department: Department, steps: number[], isActive?: boolean][] = [
  ['admin', 'Admin User', 'admin', 'Production', []],
  ['manager', 'Manager User', 'manager', 'Production', []],
  ['suresh.patil', 'Suresh Patil', 'employee', 'Production', [1]],
  ['ravi.menon', 'Ravi Menon', 'employee', 'Production', [2, 3]],
  ['neha.joshi', 'Neha Joshi', 'employee', 'Quality', [4, 5]],
  ['kiran.das', 'Kiran Das', 'employee', 'Production', [6, 8]],
  ['divya.shah', 'Divya Shah', 'employee', 'Production', [7]],
  ['imran.ali', 'Imran Ali', 'employee', 'Production', [9, 10]],
  ['meera.nair', 'Meera Nair', 'employee', 'Quality', [11, 12]],
  ['arjun.pillai', 'Arjun Pillai', 'employee', 'Production', [13, 14, 15]],
  ['lata.verma', 'Lata Verma', 'employee', 'Store', [16]],
  ['kavita.rao', 'Kavita Rao', 'employee', 'Production', [2, 8, 9]],
  ['rohan.desai', 'Rohan Desai', 'employee', 'Quality', [4, 11]],
  ['tarun.bose', 'Tarun Bose', 'employee', 'Production', [], false],
];

// Usual minutes of work and of waiting before each step.
const WORK = [4, 44, 3, 27, 6, 21, 17, 20, 31, 3, 52, 4, 24, 9, 4, 5];
const WAIT = [0, 9, 2, 21, 1, 15, 13, 8, 8, 3, 38, 4, 12, 5, 6, 11];
// Some people are quicker than others at the same step.
const PACE: Record<string, number> = { 'kavita.rao': 0.85, 'rohan.desai': 1.15 };
const DESCRIPTIONS: Record<string, string> = {
  'Cable tension low': 'Tension is below the limit on one cable.',
  'Surface scratch': 'Scratch about 3 mm long on the outer tube, near the joint.',
  'Articulation stiff': 'The wrist does not move freely to the left.',
  'Jaw misaligned': 'The jaws do not close evenly at the tip.',
  'RFID not readable': 'The reader does not find the tag.',
};
const ORDER_SIZE = 20;
const MINUTE = 60_000;

/** Same sequence every time, so the sample looks the same after each reset. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Builds the sample in memory and returns the table rows. The caller sets its own store afterwards. */
export async function buildSample(): Promise<Item[]> {
  const memory = new MemoryStore();
  useStore(memory);
  const realNow = clock.now;
  const end = realNow();
  const random = dice(1046);
  const pick = <T>(list: T[]): T => list[Math.floor(random() * list.length)]!;
  const about = (minutes: number) => minutes * (0.6 + random() * 0.8) * MINUTE;
  const at = (time: number) => { clock.now = () => time; };

  try {
    at(end - 16 * DAY);
    const credentials = await hashPassword(SAMPLE_PASSWORD);
    const users = new Map<string, User>();
    for (const [username, name, role, department, steps, isActive = true] of SAMPLE_USERS) {
      const user: User = { username, name, role, department, steps, isActive, ...credentials, createdAt: nowIso(), updatedAt: nowIso() };
      users.set(username, user);
      await db.write({ put: userItem(user) });
    }
    await addStarterLists();
    const admin = users.get('admin')!;
    const { types, instruments } = await catalog();
    const defects = (await defectTypes()).filter((t) => t.name !== 'Other');
    const names = instruments.filter((i) => !i.checkName);
    const someone = (step: number) => pick([...users.values()].filter((u) => u.steps.includes(step)));

    // Start times: the last two weeks without Sundays, and what is on the line now.
    const starts: { time: number; live: boolean }[] = [];
    const today = dayOf(end);
    for (let back = 14; back >= 1; back--) {
      const day = addDays(today, -back);
      if (new Date(`${day}T00:00:00Z`).getUTCDay() === 0) continue;
      const opening = new Date(`${day}T03:00:00Z`).getTime(); // 08:30 IST
      for (let n = 6 + Math.floor(random() * 4); n > 0; n--) starts.push({ time: opening + random() * 150 * MINUTE, live: false });
    }
    for (let n = 0; n < 34; n++) starts.push({ time: end - (5 + (n / 34) * 440 + random() * 10) * MINUTE, live: true });
    starts.sort((a, b) => a.time - b.time);

    let order: Order | null = null;
    let inThisOrder = 0;
    let number = 8600;
    let heldNow = 0;
    for (const { time, live } of starts) {
      if (!order || inThisOrder === ORDER_SIZE) {
        at(time - 40 * MINUTE);
        order = await createOrder(admin, { quantity: ORDER_SIZE, dueDate: addDays(dayOf(time), 12) });
        inThisOrder = 0;
      }
      inThisOrder++;
      number += 1 + Math.floor(random() * 3);
      const item = pick(names);
      const day = dayOf(time);
      const code = readCode(`SPD M${day.slice(8)}${day.slice(5, 7)}${day.slice(0, 4)} ${number}`) as Code;
      at(time - 5 * MINUTE);
      await addCode(admin, order.no, code, types.find((t) => t.id === item.typeId)!, item);
      const now = async () => await getInstrument(code.key) as Instrument;

      const defectStep = live ? (heldNow < 3 && random() < 0.3 ? 0 : -1) : random() < 0.09 ? pick([2, 4, 7, 8, 9, 11]) : -1;
      let moment = time;
      for (let step = 1; step <= LAST_STEP; step++) {
        moment += step === 1 ? 0 : about(WAIT[step - 1]!) * (live && random() < 0.05 ? 12 : 1);
        if (moment > end) break;
        at(moment);
        const worker = someone(step);
        const work = () => about(WORK[step - 1]!) * (PACE[worker.username] ?? 1);
        await arrive(worker, step, await now());
        moment += work();
        if (moment > end) break;
        at(moment);
        if (step === defectStep || (defectStep === 0 && step >= 4 && random() < 0.4)) {
          const type = pick(defects);
          const defect = await markDefective(worker, step, await now(), type, DESCRIPTIONS[type.name] ?? type.name);
          if (live) { heldNow++; break; }
          moment += about(70);
          at(moment);
          await closeDefect(admin, defect, pick(SOLUTIONS));
          moment += about(6);
          at(moment);
          await arrive(worker, step, await now());
          moment += work();
          at(moment);
        }
        await complete(worker, step, await now());
      }
    }
    at(end - 8 * MINUTE);
    await createOrder(admin, { quantity: 10, dueDate: addDays(today, 18) });
    return [...memory.items.values()];
  } finally {
    clock.now = realNow;
  }
}
