"use client";

import { ChevronLeft, ChevronRight, CircleCheck, PackageCheck, Users } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { stepName } from "@backend/lib/steps";
import { Figures } from "@/components/figures";
import { LineBoard } from "@/components/line-board";
import { LOOK_TILE, lookOf, Mark, type Look } from "@/components/marks";
import { Avatar, Badge, Button, Card, CardHead, Code, Dialog, Empty, IconButton, Loading, PageHead, Row, Table } from "@/components/ui/kit";
import { useApi } from "@/lib/api";
import { clockTime, count, initials, smartTime, useBreak, useNow, useSince } from "@/lib/format";
import type { Dashboard, Instrument, StepCount } from "@/lib/types";
import { cn } from "@/lib/utils";

const traceOf = (code: string) => `/trace?code=${code}`;
const SHORT = 6;

export default function DashboardPage() {
  const { data, error } = useApi<Dashboard>("/api/dashboard");
  const now = useNow();
  const pause = useBreak();
  const router = useRouter();
  // The open step is part of the address, so Back from an instrument returns to it.
  const step = Number(useSearchParams().get("step"));
  const [all, setAll] = useState(false);

  const items = data?.instruments ?? [];
  const oldest = (a: Instrument, b: Instrument) => (a.since > b.since ? 1 : -1);
  const open = items.filter((i) => i.state === "progress").sort((a, b) => -oldest(a, b));
  const waiting = items.filter((i) => i.state === "waiting");
  const late = waiting.filter((i) => i.tooLong).sort(oldest);
  const held = items.filter((i) => i.state === "held").sort(oldest);
  const chosen = data?.steps.find((s) => s.no === step);
  const show = (no: number) => (chosen ? router.replace : router.push)(`/dashboard?step=${no}`, { scroll: false });

  return (
    <>
      <PageHead title="Live Dashboard" home={null} note={data && `${count(items.length, "instrument")} on the line. Updates by itself, last at ${clockTime(data.at)}`}>{pause && <Badge tone="amber">{pause}</Badge>}</PageHead>
      {!data ? <Loading error={error} /> : (
        <>
          {/* The key numbers are also the key to the marks on the line below. */}
          <Figures items={[
            { label: "Working on it", value: open.length, mark: "progress" },
            { label: "Waiting", value: waiting.length - late.length, mark: "waiting" },
            { label: `Waiting over ${data.waitLimitMinutes} min`, value: late.length, mark: "late", tone: late.length ? "amber" : undefined },
            { label: "Held as defective", value: held.length, mark: "held", tone: held.length ? "red" : undefined, href: "/defects" },
            { label: "In store today", value: data.submittedToday, icon: PackageCheck },
          ]} />
          <Card className="mb-4"><LineBoard steps={data.steps} instruments={data.instruments} now={now} onOpen={show} /></Card>

          <div className="grid items-start gap-4 min-[88rem]:grid-cols-[minmax(0,1fr)_clamp(350px,24vw,380px)]">
            <Attention rows={[...held, ...late]} now={now} />
            <Card className="min-[88rem]:order-first">
              <CardHead title="Who is working on what">{open.length > SHORT && <Button size="sm" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${open.length}`}</Button>}</CardHead>
              {open.length ? (
                <Table head={["Employee", "Step", "Code", "Instrument", "Open for", ""]}>
                  {(all ? open : open.slice(0, SHORT)).map((i) => <OpenRow key={i.code} instrument={i} now={now} />)}
                </Table>
              ) : <Empty icon={Users} title="Nobody has an open ticket">A ticket opens when an employee marks an instrument as Arrived.</Empty>}
            </Card>
          </div>

          {chosen && <StepDialog step={chosen} rows={data.instruments.filter((i) => i.step === chosen.no)} now={now} onStep={show} onClose={() => router.replace("/dashboard", { scroll: false })} />}
        </>
      )}
    </>
  );
}

const MarkTile = ({ look }: { look: Look }) => <span aria-hidden className={cn("grid size-9.5 shrink-0 place-items-center rounded-xl", LOOK_TILE[look])}><Mark look={look} className="size-3.5" /></span>;

/** What needs somebody now: held instruments first, then those waiting too long. */
function Attention({ rows, now }: { rows: Instrument[]; now: number }) {
  const since = useSince();
  const [all, setAll] = useState(false);
  return (
    <Card>
      <CardHead title="Needs attention">{rows.length > SHORT && <Button size="sm" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</Button>}</CardHead>
      {rows.length ? (
        <ul className="divide-y divide-line">
          {(all ? rows : rows.slice(0, SHORT)).map((i) => (
            <li key={i.code}>
              <Link href={i.state === "held" ? `/defects?id=${i.defectId}` : traceOf(i.code)} className="group flex items-center gap-3.5 py-3 pr-4 pl-5 transition hover:bg-white/80">
                <MarkTile look={i.state === "held" ? "held" : "late"} />
                <span className="min-w-0 flex-1"><Code className="text-ink">{i.display}</Code><span className="block truncate text-sm text-grey">Step {i.step}, {i.state === "held" ? i.defectName : stepName(i.step)}</span></span>
                <span className="text-right text-sm whitespace-nowrap text-grey">{i.state === "held" ? "Held" : "Waiting"}<b className="block font-medium text-ink tabular-nums">{since(i.since, now)}</b></span>
                <ChevronRight aria-hidden className="size-4.5 text-grey transition group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            </li>
          ))}
        </ul>
      ) : <Empty icon={CircleCheck} title="All good">Nothing is held, and nothing waits too long.</Empty>}
    </Card>
  );
}

function OpenRow({ instrument: i, now }: { instrument: Instrument; now: number }) {
  const since = useSince();
  return (
    <Row to={traceOf(i.code)}>
      <td className="font-medium whitespace-nowrap"><span className="flex items-center gap-3 min-[88rem]:max-[96rem]:[&>span]:hidden"><Avatar>{initials(i.employeeName ?? "")}</Avatar>{i.employeeName}</span></td>
      <td className="whitespace-nowrap text-ink2">{i.step}. {stepName(i.step)}</td>
      <td><Link href={traceOf(i.code)} className="hover:underline"><Code>{i.display}</Code></Link></td>
      <td className="text-ink2">{i.name}</td>
      <td className="whitespace-nowrap tabular-nums"><b className="font-medium">{since(i.since, now)}</b><span className="ml-2 text-sm text-grey min-[88rem]:max-[108rem]:hidden">since {smartTime(i.since, now)}</span></td>
    </Row>
  );
}

/** One station, beside the line. The arrows walk along the line. */
function StepDialog({ step, rows, now, onStep, onClose }: { step: StepCount; rows: Dashboard["instruments"]; now: number; onStep: (no: number) => void; onClose: () => void }) {
  const since = useSince();
  const groups = ([["Held", "held"], ["Waiting", "waiting"], ["Working on it", "progress"]] as const)
    .map(([title, state]) => ({ title, list: rows.filter((i) => i.state === state).sort((a, b) => (a.since > b.since ? 1 : -1)) })).filter((g) => g.list.length);
  return (
    <Dialog side title={`Step ${step.no}. ${step.name}`} onClose={onClose}
      note={`${step.department}. ${step.employees.length ? `Done by ${step.employees.join(", ")}` : "No employee is assigned yet"}.`}
      tools={<>
        <IconButton icon={ChevronLeft} label="Step before" disabled={step.no === 1} onClick={() => onStep(step.no - 1)} className="disabled:opacity-30" />
        <IconButton icon={ChevronRight} label="Next step" disabled={step.no === 16} onClick={() => onStep(step.no + 1)} className="disabled:opacity-30" />
      </>}>
      {groups.map(({ title, list }) => (
        <section key={title} className="mt-5">
          <h3 className="mb-2 text-sm font-medium text-grey">{title}, {list.length}</h3>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line">
            {list.map((i) => (
              <li key={i.code}>
                <Link href={traceOf(i.code)} className="group flex items-center gap-3.5 px-3.5 py-3 transition hover:bg-subtle max-sm:gap-2.5 max-sm:[&>svg]:hidden">
                  <MarkTile look={lookOf(i)} />
                  <span className="min-w-0 flex-1"><Code className="text-ink">{i.display}</Code><span className="block truncate text-sm text-grey">{i.name}</span></span>
                  <span className="text-right text-sm text-grey">{i.state === "held" ? i.defectName : i.state === "progress" ? i.employeeName : i.tooLong ? "Too long" : "Since " + smartTime(i.since, now)}<b className="block font-medium whitespace-nowrap text-ink tabular-nums">{since(i.since, now)}</b></span>
                  <ChevronRight aria-hidden className="size-4.5 text-grey transition group-hover:translate-x-0.5 group-hover:text-primary" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!rows.length && <Empty icon={CircleCheck} title="No instrument is at this step now" />}
    </Dialog>
  );
}
