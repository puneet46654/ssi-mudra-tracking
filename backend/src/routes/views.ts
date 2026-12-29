import { clock } from '../config';
import type { Defect, Instrument, Ticket } from '../lib/flow';
import { worked, type Counting } from '../lib/settings';

/** What the screens get; table keys stay in the backend. */
export const publicInstrument = (i: Instrument) => ({
  code: i.code, display: i.display, codeDate: i.codeDate, typeName: i.typeName, name: i.name, orderNo: i.orderNo,
  step: i.step, state: i.state, since: i.since, createdAt: i.createdAt, startedAt: i.startedAt, doneAt: i.doneAt,
  employee: i.employee, employeeName: i.employeeName, defectId: i.defectId, defectName: i.defectName, defects: i.defects,
});

export const publicTicket = (t: Ticket, counting: Counting) => ({
  code: t.code, display: t.display, name: t.name, step: t.step, department: t.department, employee: t.employee, employeeName: t.employeeName,
  arrivedAt: t.arrivedAt, endedAt: t.endedAt, status: t.status, waitedMs: t.waitedMs,
  workedMs: t.status === 'open' ? worked(t.arrivedAt, clock.now(), counting) : t.workedMs,
});

export const publicDefect = (d: Defect) => ({
  id: d.id, code: d.code, display: d.display, name: d.name, typeName: d.typeName, orderNo: d.orderNo, defectTypeId: d.defectTypeId,
  defectName: d.defectName, description: d.description, step: d.step, foundBy: d.foundBy, foundByName: d.foundByName, foundAt: d.foundAt,
  status: d.status, solution: d.solution, closedAt: d.closedAt, closedByName: d.closedByName,
});
