"use client";

import { ChartColumn, Download, FileText, PackageCheck, ShieldCheck, Timer, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import { Figures } from "@/components/figures";
import { usePeriod } from "@/components/period";
import { useTip } from "@/components/tip";
import { Button, Card, CardHead, Empty, Loading, PageHead } from "@/components/ui/kit";
import { fetchOnce, useApi } from "@/lib/api";
import { saveExcel, savePdf, type Sheet } from "@/lib/export";
import { count, dayRange, duration, fullDay, useSince } from "@/lib/format";
import { completedSheet, defectSheet, performanceSheet, progressSheet } from "@/lib/sheets";
import type { Dashboard, Defect, Performance, Report } from "@/lib/types";
import { cn } from "@/lib/utils";

type Save = <T>(sheet: Sheet<T>) => Promise<void>;

export default function ReportsPage() {
  const { from, to, query, picker } = usePeriod("reports", [{ label: "Day", days: 1 }, { label: "2 weeks", days: 14 }, { label: "Month", days: 30 }], 14);
  const { data, error } = useApi<Report>(`/api/reports?${query}`);
  const since = useSince();
  const period = dayRange(from, to);
  // Each file is made from fresh data at the moment of the click.
  const files: { title: string; note: string; make: (save: Save) => Promise<void> }[] = [
    { title: "Instruments completed", note: "Every instrument submitted at Step 16, with total time", make: async (save) => save(completedSheet((await fetchOnce<Report>(`/api/reports?${query}`)).instruments, period)) },
    { title: "Work in progress", note: "Everything on the line at this moment, by step", make: async (save) => save(progressSheet((await fetchOnce<Dashboard>("/api/dashboard")).instruments, Date.now(), since)) },
    { title: "Defects by step and type", note: "What was found, by whom, and how it was solved", make: async (save) => save(defectSheet((await fetchOnce<{ defects: Defect[] }>(`/api/defects?${query}`)).defects, period)) },
    { title: "Employee performance", note: "Completed count and average step time per employee", make: async (save) => save(performanceSheet((await fetchOnce<Performance>(`/api/performance?${query}`)).employees, period)) },
  ];

  return (
    <>
      <PageHead title="Reports" note={period}>{picker}</PageHead>
      {!data ? <Loading error={error} /> : (
        <>
          <Figures items={[
            { label: "Instruments completed", value: data.completed, icon: PackageCheck, note: "received in store" },
            { label: "Average total time", value: data.completed ? duration(data.averageTotalMs) : "-", icon: Timer, note: "Step 1 to 16" },
            { label: "First-pass rate", icon: ShieldCheck, value: data.firstPassRate === null ? "-" : `${Math.round(data.firstPassRate * 100)}%`, note: "without any defect" },
            { label: "On the line now", value: data.workInProgress, icon: Workflow, note: "in all 16 steps" },
          ]} />
          <div className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <PerDay data={data} />
            <SlowSteps data={data} />
          </div>
        </>
      )}
      <Card>
        <CardHead title="Download reports" note={`For ${period}. Change the days at the top.`} />
        <ul className="grid gap-3 p-4 lg:grid-cols-2">
          {files.map(({ title, note, make }) => (
            <li key={title} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-white/70 px-4.5 py-3.5">
              <div><p className="font-medium">{title}</p><p className="text-sm text-grey">{note}</p></div>
              <div className="flex gap-2.5">
                <Button size="sm" icon={Download} aria-label={`${title}, Excel`} onClick={() => make(saveExcel)}>Excel</Button>
                <Button size="sm" icon={FileText} aria-label={`${title}, PDF`} onClick={() => make(savePdf)}>PDF</Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

/** Round numbers for the lines behind the bars: never more than 4 of them. */
function ticksFor(most: number): number[] {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((n) => most / n <= 4) ?? Math.ceil(most / 4);
  return Array.from({ length: Math.ceil(most / step) }, (_, i) => (i + 1) * step);
}

function PerDay({ data }: { data: Report }) {
  const tip = useTip();
  const days = data.perDay;
  const best = days.reduce((a, b) => (b.count > a.count ? b : a), days[0]);
  const ticks = ticksFor(Math.max(1, best.count));
  const top = ticks[ticks.length - 1];
  const every = Math.ceil(days.length / 16);
  const alone = days.filter((d) => d.count === best.count).length === 1;
  const pointed = days.find((d) => d.day === tip.id);
  return (
    <Card className="flex flex-col">
      <CardHead title="Completed per day" note="Received in store" />
      <div className="flex min-h-64 flex-1 flex-col pt-7 pr-5 pb-4 pl-12">
        <div className="relative flex-1 border-b border-grey/40">
          {ticks.map((n) => <span key={n} aria-hidden className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(n / top) * 100}%` }}><span className="absolute -top-2.5 right-full mr-2.5 text-xs leading-5 text-grey tabular-nums">{n}</span></span>)}
          <ul aria-label="Completed per day" className="absolute inset-0 flex">
            {days.map(({ day, count: n }) => (
              <li key={day} {...tip.over(day)} className="group flex h-full min-w-0 flex-1 items-end justify-center">
                <span className={cn("relative w-[calc(100%-2px)] max-w-7 rounded-t-sm bg-done transition-[filter] group-hover:brightness-85", days.length <= 31 && "sm:w-3/5")} style={{ height: `${(n / top) * 100}%` }}>
                  {n > 0 && alone && day === best.day && <b aria-hidden className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-sm font-semibold">{n}</b>}
                </span>
                <span className="sr-only">{fullDay(day)}: {n}</span>
              </li>
            ))}
          </ul>
        </div>
        <div aria-hidden className="mt-2 flex h-4.5">{days.map(({ day }, i) => <span key={day} className={cn("flex min-w-0 flex-1 justify-center text-xs whitespace-nowrap text-grey tabular-nums", days.length > 8 && (i / every) % 2 === 1 && "max-sm:invisible")}>{i % every === 0 ? (i === 0 || (Number(day.slice(8)) <= every && days.length > 1) ? fullDay(day).slice(0, 6) : Number(day.slice(8))) : ""}</span>)}</div>
      </div>
      {tip.bubble(pointed && <><b>{count(pointed.count, "instrument")}</b>{fullDay(pointed.day)}</>)}
    </Card>
  );
}

function SlowSteps({ data }: { data: Report }) {
  const tip = useTip();
  const all = data.stepTimes.map((s) => ({ ...s, total: s.workingMs + s.waitingMs }));
  const steps = all.filter((s) => s.total > 0).sort((a, b) => b.total - a.total).slice(0, 6);
  const most = steps[0]?.total ?? 1;
  const pointed = steps.find((s) => String(s.step) === tip.id);
  return (
    <Card>
      <CardHead title="Slowest steps" note="Average time per instrument">
        <ul className="flex gap-4 text-sm text-ink2"><li className="flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm bg-wait" />Waiting</li><li className="flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm bg-work" />Working</li></ul>
      </CardHead>
      {steps.length ? (
        <ul className="grid gap-1 p-2.5">
          {steps.map((s) => (
            <li key={s.step} {...tip.over(String(s.step))} className="rounded-xl px-2.5 py-1.5 transition hover:bg-subtle">
              <p className="flex justify-between gap-3 text-sm"><span className="font-medium">{s.step}. {s.name}</span><b className="font-semibold tabular-nums">{duration(s.total)}</b></p>
              <span aria-hidden className="mt-1.5 flex h-2.5 gap-0.5" style={{ width: `${(s.total / most) * 100}%` }}>
                {s.waitingMs > 0 && <i className="rounded-sm bg-wait" style={{ flexGrow: s.waitingMs }} />}{s.workingMs > 0 && <i className="rounded-sm bg-work" style={{ flexGrow: s.workingMs }} />}
              </span>
              <span className="sr-only">{duration(s.waitingMs)} waiting, {duration(s.workingMs)} working</span>
            </li>
          ))}
        </ul>
      ) : <Empty icon={ChartColumn} title="No completed steps in these days" />}
      {tip.bubble(pointed && <><b>{pointed.name}</b><Line look="bg-wait">{duration(pointed.waitingMs)} waiting</Line><Line look="bg-work">{duration(pointed.workingMs)} working</Line></>)}
    </Card>
  );
}
const Line = ({ look, children }: { look: string; children: ReactNode }) => <span className="mt-0.5 flex items-center gap-2 text-white"><i className={cn("h-0.5 w-3 rounded-full", look)} />{children}</span>;
