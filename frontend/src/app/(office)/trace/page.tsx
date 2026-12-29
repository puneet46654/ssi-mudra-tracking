"use client";

import { Check, FileText, History, ScanLine, Search, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { readCode } from "@backend/lib/code";
import { elapsed } from "@backend/lib/settings";
import { InstrumentBack } from "@/components/instrument-back";
import { nowAt, StatusBadge, STATUS } from "@/components/status";
import { useTip } from "@/components/tip";
import { Button, Card, CardHead, Chip, Code, Dialog, DialogActions, Empty, Field, FormError, Loading, PageHead, Row, SearchBox, Select, Table, TextArea, Tile, useSubmit } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { savePdf } from "@/lib/export";
import { dayTime, duration, smartTime, useNow, useSettings, useSince, type Since } from "@/lib/format";
import { useIsAdmin } from "@/lib/me";
import type { Instrument, Settings, Ticket, Trace, TraceStep } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function TracePage() {
  const router = useRouter();
  const params = useSearchParams();
  const code = params.get("code") ?? "";
  const query = params.get("q") ?? "";
  const since = useSince();
  const trace = useApi<Trace>(code ? `/api/instruments/${encodeURIComponent(code)}` : null);
  const found = useApi<{ instruments: Instrument[]; more: number }>(!code && query ? `/api/instruments?q=${encodeURIComponent(query)}` : null);
  const open = (key: string) => router.push(`/trace?code=${key}`);
  const data = trace.data;

  return (
    <>
      <PageHead title="Instrument Trace">
        {data && <Button icon={FileText} onClick={() => exportTrace(data, since)}>PDF</Button>}
      </PageHead>
      <div className="mb-4">
        {/* A new code in the address starts the box again with that code. */}
        <SearchForm key={code || query} start={data?.instrument.display ?? (code || query)} onSearch={(text) => {
          const read = readCode(text);
          if (typeof read !== "string") open(read.key); else if (text.trim()) router.push(`/trace?q=${encodeURIComponent(text.trim())}`);
        }} />
      </div>
      {data ? <History16 data={data} /> : code ? (
        trace.error?.status === 404 ? <Card><Empty icon={ScanLine} title="No instrument has this code">Check the three lines on the back, or search with the last 4 numbers.</Empty></Card> : <Loading error={trace.error} />
      ) : query ? (
        !found.data ? <Loading error={found.error} /> : (
          <Card>
            <CardHead title={`Results for "${query}"`} note={found.data.more ? `First 20 of ${20 + found.data.more}. Write more of the code to narrow it down.` : `${found.data.instruments.length} found`} />
            {found.data.instruments.length ? (
              <Table head={["Code", "Instrument", "Order", "Now at", "Status", ""]}>
                {found.data.instruments.map((i) => (
                  <Row key={i.code} onOpen={() => open(i.code)}>
                    <td><button type="button" onClick={() => open(i.code)} className="hover:underline"><Code>{i.display}</Code></button></td>
                    <td className="font-medium">{i.name}</td><td className="text-ink2">Order {i.orderNo}</td><td className="text-ink2">{nowAt(i)}</td><td className="state"><StatusBadge status={i.state} /></td>
                  </Row>
                ))}
              </Table>
            ) : <Empty icon={Search} title="Nothing found">Try the last 4 numbers of the code, or part of the instrument name.</Empty>}
          </Card>
        )
      ) : (
        <Card className="grid justify-items-center px-6 py-14 text-center">
          <InstrumentBack short="" date="" number="" className="max-w-[250px] drop-shadow-xl" />
          <h2 className="mt-7 text-xl font-semibold tracking-[-0.02em]">Which instrument?</h2>
          <p className="mt-1.5 max-w-md text-ink2">Scan it, or type the code from its back. The last 4 numbers or part of the instrument name are enough.</p>
        </Card>
      )}
    </>
  );
}

function SearchForm({ start, onSearch }: { start: string; onSearch: (text: string) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <form className="flex gap-2.5" onSubmit={(event) => { event.preventDefault(); onSearch(text ?? start); }}>
      <SearchBox aria-label="Code or instrument name" autoFocus={!start} placeholder="Type or scan a code, or write part of the instrument name" value={text ?? start} onChange={(event) => setText(event.target.value)} className="min-w-0 flex-1" />
      <Button look="primary" type="submit">Search</Button>
    </form>
  );
}

const describe = ({ instrument: i, steps }: Trace, now: number, since: Since) => {
  const step = steps[i.step - 1];
  if (i.state === "done") return `Received in store ${dayTime(i.doneAt!)}.`;
  if (i.state === "progress") return `Step ${i.step} of 16, ${step.name}. With ${i.employeeName} since ${smartTime(i.since, now)}.`;
  if (i.state === "held") return `Held at Step ${i.step}, ${step.name}: ${i.defectName}.`;
  return `Waiting at Step ${i.step} of 16, ${step.name}, for ${since(i.since, now)}.`;
};

function History16({ data }: { data: Trace }) {
  const now = useNow();
  const since = useSince();
  const admin = useIsAdmin();
  const settings = useSettings();
  const [correcting, setCorrecting] = useState(false);
  const { instrument, steps, totals } = data;
  const [short, date, number] = instrument.display.replace(" M", " ").split(" ");
  const ahead = steps.filter((s) => s.status === "none" && !s.earlier.length);
  const canCorrect = admin && instrument.state !== "held" && (instrument.step > 1 || instrument.state !== "waiting");
  const shown = steps.filter((s) => s.status !== "none" || s.earlier.length);
  const spent = shown.flatMap((s) => [...s.earlier, s.ticket].map((t) => timesOf(t, s, instrument, now, settings)));
  const longest = Math.max(1, ...spent.map((t) => t.waited + t.worked));
  return (
    <>
      <Card className="mb-4 p-5 sm:p-6">
        <div className="flex items-center gap-7">
          {/* The back of the instrument, to compare with the one in the hand. */}
          <InstrumentBack short={short} date={date} number={number} className="w-44 shrink-0 drop-shadow-lg max-md:hidden" />
          <div className="grid min-w-0 flex-1 gap-x-8 gap-y-4 min-[80rem]:grid-cols-[minmax(0,1fr)_auto] min-[80rem]:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5"><Code className="text-2xl text-ink max-sm:text-xl">{instrument.display}</Code><StatusBadge status={instrument.state} /></div>
              <p className="mt-1.5 text-lg max-sm:text-base"><b className="font-semibold">{instrument.name}</b>, <Link href={`/orders/${instrument.orderNo}`} className="font-medium text-primary hover:underline">Order {instrument.orderNo}</Link></p>
              <p className="mt-0.5 text-ink2">{describe(data, now, since)}</p>
            </div>
            <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:max-[80rem]:grid-cols-4">
              <Tile label="Started">{instrument.startedAt ? dayTime(instrument.startedAt) : "Not yet"}</Tile>
              <Tile label={instrument.state === "done" ? "Total time" : "On the line"}>{duration(totals.onLineMs)}</Tile>
              <Tile label="Working">{duration(totals.workingMs)}</Tile>
              <Tile label="Waiting">{duration(totals.waitingMs)}</Tile>
            </div>
          </div>
        </div>
        <StepTrack steps={steps} text={describe(data, now, since)} />
      </Card>
      <Card>
        <CardHead title="Step history">
          <ul aria-label="Colours of the time bars" className="mr-auto flex gap-4 text-sm text-ink2 max-sm:hidden"><li className="flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm bg-wait" />Waiting</li><li className="flex items-center gap-1.5"><i className="h-2.5 w-3.5 rounded-sm bg-work" />Working</li></ul>
          {canCorrect && <Button size="sm" icon={Undo2} onClick={() => setCorrecting(true)}>Correct Step</Button>}
        </CardHead>
        <Table head={["Step", "Employee", "Arrived", "Completed", "Waiting and working time", "Status"]}>
          {shown.map((s) => (
            <Fragment key={s.no}>
              {s.earlier.map((t) => <TicketRow key={t.arrivedAt} step={s} ticket={t} now={now} times={timesOf(t, s, instrument, now, settings)} longest={longest} earlier />)}
              <TicketRow step={s} ticket={s.ticket} now={now} times={timesOf(s.ticket, s, instrument, now, settings)} longest={longest} />
            </Fragment>
          ))}
        </Table>
        {ahead.length > 0 && <p className="border-t border-line px-5 py-3 text-sm text-grey">Still to come: {ahead.length > 1 ? `Steps ${ahead[0].no} to ${ahead[ahead.length - 1].no}` : "Step 16"}, {ahead.map((s) => s.name).slice(0, 3).join(", ")}{ahead.length > 3 && " and more"}.</p>}
      </Card>
      {correcting && <CorrectDialog data={data} onClose={() => setCorrecting(false)} />}
    </>
  );
}

type Times = { waited: number; worked: number };
/** How long an instrument waited for a step and how long the work took; still counting for the step it is at. */
function timesOf(t: Ticket | undefined, step: TraceStep, i: Instrument, now: number, settings: Settings): Times {
  if (!t) return { waited: step.status === "waiting" ? elapsed(i.since, now, settings) : 0, worked: 0 };
  return { waited: t.waitedMs ?? 0, worked: t.status === "open" ? elapsed(t.arrivedAt, now, settings) : t.workedMs ?? 0 };
}

/** The 16 steps in one row: done, now, and still to come. */
function StepTrack({ steps, text }: { steps: TraceStep[]; text: string }) {
  const tip = useTip();
  const looks = { completed: "border-done bg-done text-white", progress: "border-work bg-work text-white ring-4 ring-work/15", waiting: "border-wait bg-white text-warning ring-4 ring-wait/20", held: "border-held bg-held text-white ring-4 ring-held/15", none: "border-transparent bg-[#e3e8f3] text-grey" };
  const pointed = steps.find((s) => String(s.no) === tip.id);
  return (
    <div role="img" aria-label={text} className="mt-6 grid grid-cols-8 gap-y-2.5 md:grid-cols-16">
      {steps.map((s) => (
        <span key={s.no} {...tip.over(String(s.no))} className="relative grid place-items-center py-1">
          {s.no > 1 && <i className={cn("absolute top-1/2 right-1/2 h-1 w-full -translate-y-1/2", s.no === 9 && "max-md:right-1/2 max-md:w-1/2", s.status === "none" ? "bg-belt" : "bg-done")} />}
          <span className={cn("relative z-1 grid size-8.5 place-items-center rounded-full border-2 text-sm max-sm:size-7 max-sm:text-xs font-semibold tabular-nums", looks[s.status])}>{s.status === "completed" ? <Check className="size-4" strokeWidth={3} /> : s.no}</span>
        </span>
      ))}
      {tip.bubble(pointed && <><b>Step {pointed.no}. {pointed.name}</b>{STATUS[pointed.status].label}{pointed.ticket?.employeeName && `, ${pointed.ticket.employeeName}`}</>)}
    </div>
  );
}

function TicketRow({ step, ticket: t, now, times, longest, earlier }: { step: TraceStep; ticket?: Ticket; now: number; times: Times; longest: number; earlier?: boolean }) {
  return (
    <tr className={earlier ? "bg-subtle text-ink2" : undefined}>
      <td className="lg:whitespace-nowrap"><span className="flex items-center gap-2.5"><Chip>{step.no}</Chip><span>{step.name}{earlier && <span className="flex items-center gap-1 text-sm text-grey"><History className="size-3.5" />before</span>}</span></span></td>
      <td className="font-medium whitespace-nowrap">{t?.employeeName ?? <span className="text-grey">-</span>}</td>
      <td className="whitespace-nowrap text-ink2 tabular-nums">{t ? smartTime(t.arrivedAt, now) : "-"}</td>
      <td className="whitespace-nowrap text-ink2 tabular-nums">{t?.status === "completed" && t.endedAt ? smartTime(t.endedAt, now) : "-"}</td>
      <td className="wide lg:w-[30%] lg:min-w-52"><TimeBar {...times} longest={longest} /></td>
      <td className="state">{earlier && t ? <span className="text-sm">{{ defective: "Defective", cancelled: "Released", completed: "Done before", open: "Open" }[t.status]}</span> : <StatusBadge status={step.status} />}</td>
    </tr>
  );
}

/** Waiting and working time of one step, drawn against the longest step of this instrument. */
function TimeBar({ waited, worked, longest }: Times & { longest: number }) {
  return (
    <span className="block">
      <span className="block text-sm whitespace-nowrap text-grey tabular-nums sm:max-lg:text-xs">
        {waited >= 30_000 && <><b className="font-medium text-ink">{duration(waited)}</b> waiting</>}{waited >= 30_000 && worked > 0 && ", "}{(worked > 0 || waited < 30_000) && <><b className="font-medium text-ink">{duration(worked)}</b> working</>}
      </span>
      <span aria-hidden className="mt-1 flex h-2 gap-0.5" style={{ width: `${Math.max(1.5, ((waited + worked) / longest) * 100)}%` }}>
        {waited >= 30_000 && <i className="min-w-0.5 rounded-sm bg-wait" style={{ flexGrow: waited }} />}{worked > 0 && <i className="min-w-0.5 rounded-sm bg-work" style={{ flexGrow: worked }} />}
      </span>
    </span>
  );
}

function CorrectDialog({ data: { instrument, steps }, onClose }: { data: Trace; onClose: () => void }) {
  const last = instrument.state === "waiting" ? instrument.step - 1 : instrument.step;
  const [step, setStep] = useState(String(last));
  const [reason, setReason] = useState("");
  const { onSubmit, busy, error } = useSubmit(async () => {
    await send("POST", `/api/instruments/${instrument.code}/correct`, { step: Number(step), reason });
    say(`Corrected. The instrument waits at Step ${step}.`);
    onClose();
  });
  return (
    <Dialog title="Correct Step" note="Use this when a button was pressed by mistake." onClose={onClose}>
      <form onSubmit={onSubmit}>
        <div className="rounded-2xl bg-subtle p-4"><Code className="text-xl">{instrument.display}</Code><p className="mt-1 text-ink2">Now: {STATUS[instrument.state].label.toLowerCase()}{instrument.state === "done" ? "" : ` at Step ${instrument.step}, ${steps[instrument.step - 1].name}`}</p></div>
        <Field label="Send back to" note="It waits there for Arrived. The steps after it are done again." className="mt-5">
          <Select value={step} onChange={(event) => setStep(event.target.value)}>{steps.slice(0, last).reverse().map((s) => <option key={s.no} value={s.no}>Step {s.no}. {s.name}</option>)}</Select>
        </Field>
        <Field label="Reason" note="Kept in the audit log with your name" className="mt-5"><TextArea required minLength={5} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
        <FormError>{error}</FormError>
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button type="submit" look="primary" icon={Undo2} busy={busy}>Send Back</Button></DialogActions>
      </form>
    </Dialog>
  );
}

function exportTrace(data: Trace, since: Since) {
  const { instrument: i, steps, totals } = data;
  const rows = steps.flatMap((s) => [...s.earlier.map((t) => ({ s, t: t as Ticket | undefined, earlier: true })), { s, t: s.ticket, earlier: false }]);
  return savePdf({
    file: `Trace-${i.code}`, title: i.display, subtitle: `${i.name}, ${i.typeName}, Order ${i.orderNo}`, rows,
    columns: [
      { title: "Step", value: ({ s }) => `${s.no}. ${s.name}` }, { title: "Department", value: ({ s }) => s.department }, { title: "Employee", value: ({ t }) => t?.employeeName ?? "-" },
      { title: "Arrived", value: ({ t }) => (t ? dayTime(t.arrivedAt) : "-") }, { title: "Completed", value: ({ t }) => (t?.status === "completed" && t.endedAt ? dayTime(t.endedAt) : "-") },
      { title: "Step time", value: ({ t }) => duration(t?.workedMs) }, { title: "Waited", value: ({ t }) => duration(t?.waitedMs) },
      { title: "Status", value: ({ s, t, earlier }) => (earlier ? (t?.status === "defective" ? "Defective" : "Before correction") : STATUS[s.status].label) },
    ],
  }, [describe(data, Date.now(), since), `Started ${i.startedAt ? dayTime(i.startedAt) : "not yet"}. Total ${duration(totals.onLineMs)}, working ${duration(totals.workingMs)}, waiting ${duration(totals.waitingMs)}. Printed ${dayTime(new Date().toISOString())}.`]);
}
