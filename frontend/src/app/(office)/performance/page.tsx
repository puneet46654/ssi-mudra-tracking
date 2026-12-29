"use client";

import { CircleCheck, Download, Timer, Users, Wrench } from "lucide-react";
import Link from "next/link";
import { DEPARTMENTS, STEPS } from "@backend/lib/steps";
import { Figures } from "@/components/figures";
import { usePeriod } from "@/components/period";
import { Avatar, Badge, Button, Card, Empty, Filters, Loading, PageHead, Row, SearchBox, Select, Table, useSort } from "@/components/ui/kit";
import { useApi } from "@/lib/api";
import { saveExcel } from "@/lib/export";
import { dayRange, duration, initials } from "@/lib/format";
import { useKept } from "@/lib/keep";
import { difference, differenceText, performanceSheet } from "@/lib/sheets";
import type { EmployeeFigures, Performance } from "@/lib/types";

export default function PerformancePage() {
  const { from, to, query, picker } = usePeriod("performance", [{ label: "Day", days: 1 }, { label: "Week", days: 7 }, { label: "Month", days: 30 }], 7);
  const [search, setSearch] = useKept("performance-search", "");
  const [department, setDepartment] = useKept("performance-department", "");
  const [step, setStep] = useKept("performance-step", "");
  const { data, error } = useApi<Performance>(`/api/performance?${query}&department=${department}&step=${step}`);
  const { sorted, column } = useSort<EmployeeFigures>("performance", { name: (e) => e.name, step: (e) => e.steps[0] ?? 99, completed: (e) => e.completed, average: (e) => e.averageMs, difference: (e) => (e.completed ? difference(e) : 999), open: (e) => e.openNow }, "-completed");
  const list = sorted((data?.employees ?? []).filter((e) => e.name.toLowerCase().includes(search.trim().toLowerCase())));
  const most = Math.max(1, ...list.map((e) => e.completed));

  return (
    <>
      <PageHead title="Performance" note={dayRange(from, to)}>
        {picker}
        <Button icon={Download} disabled={!list.length} onClick={() => saveExcel(performanceSheet(list, dayRange(from, to)))}>Excel</Button>
      </PageHead>
      {data && (
        <Figures items={[
          { label: "Steps completed", value: data.totals.completed, icon: CircleCheck },
          { label: "Average time per step", value: data.totals.completed ? duration(data.totals.averageMs) : "-", icon: Timer },
          { label: "Being worked on now", value: data.totals.openNow, icon: Wrench },
        ]} />
      )}
      <Card>
        <Filters active={!!(search || department || step)} onClear={() => { setSearch(""); setDepartment(""); setStep(""); }}>
          <SearchBox aria-label="Employee" placeholder="Employee" value={search} onChange={(event) => setSearch(event.target.value)} className="w-52" />
          <Select aria-label="Department" value={department} onChange={(event) => setDepartment(event.target.value)} className="w-46"><option value="">All departments</option>{DEPARTMENTS.map((d) => <option key={d}>{d}</option>)}</Select>
          <Select aria-label="Step" value={step} onChange={(event) => setStep(event.target.value)} className="w-52"><option value="">All 16 steps</option>{STEPS.map((s) => <option key={s.no} value={s.no}>{s.no}. {s.name}</option>)}</Select>
        </Filters>
        {!data ? <div className="p-5"><Loading error={error} /></div> : list.length ? (
          <Table head={[column("Employee", "name"), column("Steps", "step"), column("Completed", "completed", "largest"), column("Average time", "average"), column("Average at these steps", "difference"), column("Open now", "open", "largest"), ""]}>
            {list.map((e) => {
              const slower = difference(e);
              const page = `/performance/${encodeURIComponent(e.username)}?from=${from}&to=${to}`;
              return (
                <Row key={e.username} to={page}>
                  <td className="whitespace-nowrap"><span className="flex items-center gap-3"><Avatar>{initials(e.name)}</Avatar><span><Link href={page} className="font-medium hover:underline">{e.name}</Link>{!e.isActive && <span className="block text-sm text-grey">Inactive</span>}</span></span></td>
                  <td className="text-ink2">{e.steps.join(", ") || "-"}</td>
                  <td><span className="flex items-center gap-3"><b className="w-9 text-[17px] font-semibold tabular-nums">{e.completed}</b><span className="h-2 w-36 max-w-full overflow-hidden rounded-full bg-mist2"><i className="block h-full rounded-full bg-work" style={{ width: `${(e.completed / most) * 100}%` }} /></span></span></td>
                  <td className="font-medium whitespace-nowrap">{e.completed ? duration(e.averageMs) : "-"}</td>
                  <td className="whitespace-nowrap text-ink2">{e.completed ? <span className="flex flex-wrap items-center gap-x-2.5"><span className="whitespace-nowrap">{duration(e.stepAverageMs)}</span>{slower !== 0 && <Badge dot={false} tone={slower < 0 ? "green" : "amber"}>{differenceText(e)}</Badge>}</span> : "-"}</td>
                  <td className="tabular-nums">{e.openNow}</td>
                </Row>
              );
            })}
          </Table>
        ) : <Empty icon={Users} title="No employee matches" />}
      </Card>
    </>
  );
}
