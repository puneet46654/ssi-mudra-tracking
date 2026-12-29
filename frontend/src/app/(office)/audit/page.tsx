"use client";

import { Download, ListChecks } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { dayOf } from "@backend/lib/dates";
import { Badge, Button, Card, Code, Empty, Filters, Input, Loading, PageHead, SearchBox, Select, Table, usePages, type Tone } from "@/components/ui/kit";
import { useApi } from "@/lib/api";
import { saveExcel } from "@/lib/export";
import { clockTime, fullDay } from "@/lib/format";
import { useKept } from "@/lib/keep";
import type { AuditEntry } from "@/lib/types";

const TONES: Partial<Record<AuditEntry["action"], Tone>> = { Arrived: "blue", Completed: "green", "Defect closed": "green", Defective: "red", "Failed log in": "red", Corrected: "amber", "Code removed": "amber", "Order deleted": "amber" };

export default function AuditPage() {
  const [today] = useState(() => dayOf(Date.now()));
  const [day, setDay] = useKept("audit-day", today);
  const [search, setSearch] = useKept("audit-search", "");
  const [action, setAction] = useKept("audit-action", "");
  const { data, error } = useApi<{ entries: AuditEntry[] }>(`/api/audit?day=${day}`);
  const wanted = search.trim().toLowerCase();
  const list = (data?.entries ?? []).filter((e) => (!action || e.action === action) && (!wanted || `${e.name} ${e.username} ${e.code ?? ""}`.toLowerCase().includes(wanted)));
  const { rows, footer } = usePages(list, "audit", 20);
  const actions = [...new Set((data?.entries ?? []).map((e) => e.action))].sort();
  const details = (e: AuditEntry) => [e.step && `Step ${e.step}`, e.details].filter(Boolean).join(". ");
  return (
    <>
      <PageHead title="Audit Log" note="Nothing can be deleted">
        <Button icon={Download} disabled={!list.length} onClick={() => saveExcel({
          file: `Audit-log-${day}`, title: "Audit log", subtitle: fullDay(day), rows: list,
          columns: [{ title: "Time", width: 10, value: (e) => clockTime(e.at) }, { title: "Name", width: 24, value: (e) => e.name }, { title: "Login ID", value: (e) => e.username }, { title: "Action", value: (e) => e.action }, { title: "Code", width: 24, value: (e) => e.code ?? "" }, { title: "Details", width: 60, value: details }],
        })}>Excel</Button>
      </PageHead>
    <Card>
      <Filters active={!!(search || action || day !== today)} onClear={() => { setSearch(""); setAction(""); setDay(today); }}>
        <Input type="date" aria-label="Date" required max={today} value={day} onChange={(event) => { if (event.target.value) setDay(event.target.value); }} className="w-40" />
        <SearchBox aria-label="Employee or code" placeholder="Employee or code" value={search} onChange={(event) => setSearch(event.target.value)} className="w-60" />
        <Select aria-label="Action" value={action} onChange={(event) => setAction(event.target.value)} className="w-48"><option value="">All actions</option>{actions.map((a) => <option key={a}>{a}</option>)}</Select>
        <p className="ml-auto text-sm text-grey">{fullDay(day)}, {list.length} actions</p>
      </Filters>
      {!data ? <div className="p-5"><Loading error={error} /></div> : rows.length ? (
        <Table head={["Time", "Employee", "Action", "Code", "Details"]}>
          {rows.map((e) => (
            <tr key={e.id}>
              <td className="text-ink2 tabular-nums">{clockTime(e.at)}</td>
              <td className="font-medium whitespace-nowrap">{e.name}</td>
              <td><Badge tone={TONES[e.action] ?? "grey"}>{e.action}</Badge></td>
              <td>{e.code ? <Link href={`/trace?code=${e.code.replaceAll(" ", "")}`} className="hover:underline"><Code>{e.code}</Code></Link> : <span className="text-grey">-</span>}</td>
              <td className="min-w-40 text-sm text-ink2">{details(e) || "-"}</td>
            </tr>
          ))}
        </Table>
      ) : <Empty icon={ListChecks} title={data.entries.length ? "No action matches" : "No actions on this day"} />}
      {footer}
    </Card>
    </>
  );
}
