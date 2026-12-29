"use client";

import { CircleCheck, Download, Timer, Wrench } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { stepName } from "@backend/lib/steps";
import { Figures } from "@/components/figures";
import { Button, Card, CardHead, Code, Empty, Loading, PageHead, Row, Table, usePages } from "@/components/ui/kit";
import { useApi } from "@/lib/api";
import { saveExcel } from "@/lib/export";
import { count, dayRange, dayTime, duration } from "@/lib/format";
import type { EmployeeWork } from "@/lib/types";

/** Everything one employee completed in the chosen days. */
export default function EmployeeWorkPage() {
  const username = decodeURIComponent(useParams<{ username: string }>().username);
  const params = useSearchParams();
  const query = new URLSearchParams([...params].filter(([name]) => name === "from" || name === "to")).toString();
  const { data, error } = useApi<EmployeeWork>(`/api/performance/${encodeURIComponent(username)}?${query}`);
  const { rows, footer } = usePages(data?.tickets ?? [], `work-${username}`);
  if (!data) return <><PageHead title="Employee" home="/performance" /><Loading error={error} /></>;
  const { employee, tickets, openNow } = data;
  const period = dayRange(data.from, data.to);
  const total = tickets.reduce((sum, t) => sum + (t.workedMs ?? 0), 0);
  return (
    <>
      <PageHead title={employee.name} home="/performance" note={`${employee.department}${employee.steps.length ? `, ${employee.steps.length > 1 ? "Steps" : "Step"} ${employee.steps.join(", ")}` : ""}. ${period}`}>
        <Button icon={Download} disabled={!tickets.length} onClick={() => saveExcel({
          file: `Work-${employee.username}`, title: employee.name, subtitle: `${period}, ${count(tickets.length, "step")} completed`, rows: tickets,
          columns: [
            { title: "Code", width: 24, value: (t) => t.display }, { title: "Instrument", width: 32, value: (t) => t.name }, { title: "Step", width: 30, value: (t) => `${t.step}. ${stepName(t.step)}` },
            { title: "Arrived", value: (t) => dayTime(t.arrivedAt) }, { title: "Completed", value: (t) => dayTime(t.endedAt!) }, { title: "Step time", value: (t) => duration(t.workedMs) },
          ],
        })}>Excel</Button>
      </PageHead>
      <Figures items={[
        { label: "Steps completed", value: tickets.length, icon: CircleCheck },
        { label: "Average time per step", value: tickets.length ? duration(total / tickets.length) : "-", icon: Timer },
        { label: "Open now", icon: Wrench, value: openNow.length, note: openNow.slice(0, 2).map((i) => i.display).join(", ") },
      ]} />
      <Card>
        <CardHead title="Completed steps"><p className="text-sm text-grey">Newest first</p></CardHead>
        {rows.length ? (
          <Table head={["Code", "Instrument", "Step", "Arrived", "Completed", "Step time", ""]}>
            {rows.map((t) => (
              <Row key={`${t.code}-${t.arrivedAt}`} to={`/trace?code=${t.code}`}>
                <td><Link href={`/trace?code=${t.code}`} className="hover:underline"><Code>{t.display}</Code></Link></td>
                <td className="font-medium">{t.name}</td>
                <td className="whitespace-nowrap text-ink2">{t.step}. {stepName(t.step)}</td>
                <td className="whitespace-nowrap text-ink2 tabular-nums">{dayTime(t.arrivedAt)}</td>
                <td className="whitespace-nowrap text-ink2 tabular-nums">{dayTime(t.endedAt!)}</td>
                <td className="whitespace-nowrap tabular-nums">{duration(t.workedMs)}</td>
              </Row>
            ))}
          </Table>
        ) : <Empty icon={CircleCheck} title="Nothing completed in these days" />}
        {footer}
      </Card>
    </>
  );
}
