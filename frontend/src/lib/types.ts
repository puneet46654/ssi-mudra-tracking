import type { Action } from "@backend/lib/audit";
import type { CatalogItem, DefectType, InstrumentType } from "@backend/lib/catalog";
import type { State } from "@backend/lib/flow";
import type { publicOrder } from "@backend/lib/orders";
import type { Settings } from "@backend/lib/settings";
import type { Department } from "@backend/lib/steps";
import type { Profile, Role } from "@backend/lib/users";
import type { publicDefect, publicInstrument, publicTicket } from "@backend/routes/views";

/** Types of the API answers, taken from the backend so both sides always match. */
export type { Settings, CatalogItem, DefectType, Department, InstrumentType, Profile, Role, State };
export type Instrument = ReturnType<typeof publicInstrument>;
export type Ticket = ReturnType<typeof publicTicket>;
export type Defect = ReturnType<typeof publicDefect>;
export type Order = ReturnType<typeof publicOrder>;

export type StepInfo = { no: number; name: string; department: Department };
export type StepCount = StepInfo & { progress: number; waiting: number; held: number; employees: string[] };
export type Dashboard = { at: string; waitLimitMinutes: number; submittedToday: number; steps: StepCount[]; instruments: (Instrument & { tooLong: boolean })[] };

export type TraceStep = StepInfo & { status: "completed" | "progress" | "waiting" | "held" | "none"; ticket?: Ticket; earlier: Ticket[] };
export type Trace = { instrument: Instrument; steps: TraceStep[]; totals: { onLineMs: number; workingMs: number; waitingMs: number } };

export type MyStep = {
  step: number;
  openByStep: { step: number; open: number }[];
  waiting: Instrument[];
  mine: Instrument[];
  held: Instrument[];
  today: { completed: number; averageMs: number };
  defectTypes: { id: string; name: string }[];
};

export type EmployeeFigures = {
  username: string; name: string; department: Department; steps: number[]; isActive: boolean;
  completed: number; averageMs: number; stepAverageMs: number; openNow: number;
};
export type Performance = { from: string; to: string; employees: EmployeeFigures[]; totals: { completed: number; averageMs: number; openNow: number } };

export type EmployeeWork = { from: string; to: string; employee: Profile; tickets: Ticket[]; openNow: Instrument[] };
export type MyWork = { day: string; tickets: Ticket[] };
export type Registration = { orders: { no: number; dueDate: string; left: number }[]; types: InstrumentType[]; instruments: CatalogItem[] };

export type Report = {
  from: string; to: string; completed: number; averageTotalMs: number; firstPassRate: number | null; workInProgress: number;
  perDay: { day: string; count: number }[];
  stepTimes: { step: number; name: string; workingMs: number; waitingMs: number }[];
  instruments: (Instrument & { totalMs: number })[];
};

export type AuditEntry = { id: string; at: string; username: string; name: string; action: Action; code?: string; step?: number; details?: string };
