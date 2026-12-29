import { stepName } from "@backend/lib/steps";
import type { Sheet } from "./export";
import { dayTime, duration, type Since } from "./format";
import type { Defect, EmployeeFigures, Instrument, Report } from "./types";

/** The four reports, the same as Excel and PDF. */
const state = { waiting: "Waiting", progress: "In progress", held: "Held", done: "In store" };

export const completedSheet = (rows: Report["instruments"], period: string): Sheet<Report["instruments"][number]> => ({
  file: "Instruments-completed", title: "Instruments completed", subtitle: `${period}, ${rows.length} received in store`, rows,
  columns: [
    { title: "Code", width: 24, value: (i) => i.display }, { title: "Instrument", width: 32, value: (i) => i.name }, { title: "Type", width: 28, value: (i) => i.typeName }, { title: "Order", width: 10, value: (i) => i.orderNo },
    { title: "Started", value: (i) => dayTime(i.startedAt!) }, { title: "Received in store", value: (i) => dayTime(i.doneAt!) }, { title: "Total time", width: 14, value: (i) => duration(i.totalMs) }, { title: "Defects", width: 10, value: (i) => i.defects },
  ],
});

export const progressSheet = (rows: Instrument[], now: number, since: Since): Sheet<Instrument> => ({
  file: "Work-in-progress", title: "Work in progress", subtitle: `${dayTime(new Date(now).toISOString())}, ${rows.length} on the line`, rows,
  columns: [
    { title: "Step", width: 30, value: (i) => `${i.step}. ${stepName(i.step)}` }, { title: "Code", width: 24, value: (i) => i.display }, { title: "Instrument", width: 32, value: (i) => i.name }, { title: "Order", width: 10, value: (i) => i.orderNo },
    { title: "Status", width: 14, value: (i) => state[i.state] }, { title: "Employee", value: (i) => i.employeeName ?? "-" }, { title: "Since", value: (i) => dayTime(i.since) }, { title: "For", width: 14, value: (i) => since(i.since, now) },
  ],
});

export const defectSheet = (rows: Defect[], period: string): Sheet<Defect> => ({
  file: "Defects", title: "Defects by step and type", subtitle: `${period}, ${rows.length} defects`, rows: [...rows].sort((a, b) => a.step - b.step || a.defectName.localeCompare(b.defectName)),
  columns: [
    { title: "Step", width: 30, value: (d) => `${d.step}. ${stepName(d.step)}` }, { title: "Defect", width: 20, value: (d) => d.defectName }, { title: "Code", width: 24, value: (d) => d.display }, { title: "Instrument", width: 30, value: (d) => d.name },
    { title: "Description", width: 44, value: (d) => d.description }, { title: "Found by", value: (d) => d.foundByName }, { title: "Found", value: (d) => dayTime(d.foundAt) }, { title: "Status", width: 10, value: (d) => (d.status === "held" ? "Held" : "Closed") },
    { title: "Solved", value: (d) => d.solution ?? "-" }, { title: "Closed", value: (d) => (d.closedAt ? dayTime(d.closedAt) : "-") },
  ],
});

export const difference = (e: EmployeeFigures) => Math.round(e.averageMs / 60_000) - Math.round(e.stepAverageMs / 60_000);
export const differenceText = (e: EmployeeFigures) => {
  const minutes = difference(e);
  return !e.completed ? "-" : minutes === 0 ? "Same" : `${Math.abs(minutes)} min ${minutes < 0 ? "faster" : "slower"}`;
};
export const performanceSheet = (rows: EmployeeFigures[], period: string): Sheet<EmployeeFigures> => ({
  file: "Employee-performance", title: "Employee performance", subtitle: period, rows,
  columns: [
    { title: "Employee", width: 24, value: (e) => e.name }, { title: "Department", width: 14, value: (e) => e.department }, { title: "Steps", width: 14, value: (e) => e.steps.join(", ") || "-" }, { title: "Completed", width: 12, value: (e) => e.completed },
    { title: "Average step time", value: (e) => (e.completed ? duration(e.averageMs) : "-") }, { title: "Average for the same steps", width: 24, value: (e) => (e.completed ? duration(e.stepAverageMs) : "-") }, { title: "Difference", value: differenceText }, { title: "Open now", width: 12, value: (e) => e.openNow },
  ],
});
