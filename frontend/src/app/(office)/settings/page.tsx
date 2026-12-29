"use client";

import { Check, Plus, Trash2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { Button, Card, Field, FormError, IconButton, Input, Loading, PageHead, Segmented, useSubmit } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { duration } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

// Written out in full so that the build leaves the local tools out of the production files.
const LocalBackup = process.env.NEXT_PUBLIC_DATA_MODE === "browser" ? dynamic(() => import("@/components/local-backup")) : null;
type Data = { settings: Settings; nextOrderNo: number };

export default function SettingsPage() {
  const { data, error } = useApi<Data>("/api/settings");
  return (
    <>
      {/* Saved values changed by someone else start the form again. */}
      {data ? <Form key={JSON.stringify(data)} data={data} /> : <><PageHead title="Settings" /><Loading error={error} /></>}
      {LocalBackup && <LocalBackup />}
    </>
  );
}

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 3], ["Thu", 4], ["Fri", 5], ["Sat", 6], ["Sun", 0]] as const;
const USUAL = { start: "09:00", end: "18:00", days: [1, 2, 3, 4, 5, 6] };

function Form({ data: { settings, nextOrderNo } }: { data: Data }) {
  const [limit, setLimit] = useState(String(settings.waitLimitMinutes));
  const [byHours, setByHours] = useState(!!settings.workHours);
  const [hours, setHours] = useState(settings.workHours ?? USUAL);
  const [breaks, setBreaks] = useState(settings.breaks);
  const setBreak = (at: number, change: object) => setBreaks(breaks.map((b, i) => (i === at ? { ...b, ...change } : b)));
  const [atStep1, setAtStep1] = useState(settings.codesAtStep1);
  const [next, setNext] = useState(String(nextOrderNo));
  const body = { waitLimitMinutes: Number(limit), workHours: byHours ? hours : null, breaks, codesAtStep1: atStep1, nextOrderNo: Number(next) };
  const changed = JSON.stringify(body) !== JSON.stringify({ ...settings, nextOrderNo });
  const { onSubmit, busy, error } = useSubmit(async () => { await send("PATCH", "/api/settings", body); say("Settings saved."); });
  const numbers = (set: (v: string) => void, size: number) => (event: { target: { value: string } }) => set(event.target.value.replace(/\D/g, "").slice(0, size));
  return (
    <form onSubmit={onSubmit}>
      <PageHead title="Settings" note={changed ? "You have changes that are not saved" : "Every change is logged"}>
        <Button type="submit" look="primary" icon={Check} busy={busy} disabled={!changed}>Save Settings</Button>
      </PageHead>
      {error && <div className="mb-4"><FormError>{error}</FormError></div>}
      <Card className="divide-y divide-line">
        <Setting title="Waiting too long" note="After this time a waiting instrument shows under Needs attention.">
          <Field label="Minutes"><Input inputMode="numeric" required value={limit} onChange={numbers(setLimit, 5)} className="w-28 text-center font-semibold tabular-nums" /></Field>
          {Number(limit) >= 60 && <p className="text-sm text-grey">{duration(Number(limit) * 60_000)}</p>}
        </Setting>
        <Setting title="Which hours count" note="Used for step times, waiting times and the total time. Work done outside these hours still counts as working time.">
          <Segmented label="Which hours count" value={byHours ? 1 : 0} onChange={(v) => setByHours(v === 1)} options={[{ value: 0, label: "Day and night" }, { value: 1, label: "Only work hours" }]} />
          {byHours && (
            <>
              <div className="flex flex-wrap gap-3">
                <Field label="Work starts"><Input type="time" required value={hours.start} onChange={(event) => setHours({ ...hours, start: event.target.value })} className="w-36" /></Field>
                <Field label="Work ends"><Input type="time" required value={hours.end} onChange={(event) => setHours({ ...hours, end: event.target.value })} className="w-36" /></Field>
              </div>
              <div role="group" aria-label="Working days">
                <p className="mb-1.5 text-sm font-medium">Working days</p>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map(([label, day]) => {
                    const on = hours.days.includes(day);
                    return <button key={day} type="button" aria-pressed={on} onClick={() => setHours({ ...hours, days: (on ? hours.days.filter((d) => d !== day) : [...hours.days, day]).sort((a, b) => a - b) })} className={cn("h-10 w-13 rounded-field border font-medium transition", on ? "border-primary bg-primary text-white" : "border-line bg-white hover:bg-subtle")}>{label}</button>;
                  })}
                </div>
              </div>
            </>
          )}
        </Setting>
        <Setting title="Breaks" note="Every day. All clocks stop in a break, so it is not in the step time or the waiting time.">
          {breaks.map((b, i) => (
            <div key={i} role="group" aria-label={`Break ${i + 1}`} className="flex items-center gap-2">
              <Input type="time" required aria-label={`Break ${i + 1} starts`} value={b.start} onChange={(event) => setBreak(i, { start: event.target.value })} className="w-32 px-3" />
              <span className="text-grey">to</span>
              <Input type="time" required aria-label={`Break ${i + 1} ends`} value={b.end} onChange={(event) => setBreak(i, { end: event.target.value })} className="w-32 px-3" />
              <IconButton icon={Trash2} label={`Remove break ${i + 1}`} onClick={() => setBreaks(breaks.filter((_, at) => at !== i))} />
            </div>
          ))}
          {breaks.length < 8 && <Button size="sm" icon={Plus} onClick={() => setBreaks([...breaks, { start: "", end: "" }])}>Add Break</Button>}
        </Setting>
        <Setting title="Who adds the codes" note="With Step 1, employees add the code on the tablet and start work at once.">
          <Segmented label="Who adds the codes" value={atStep1 ? 1 : 0} onChange={(v) => setAtStep1(v === 1)} options={[{ value: 0, label: "Administrator" }, { value: 1, label: "Administrator and Step 1" }]} />
        </Setting>
        <Setting title="Next order number" note="Later orders count up from here. It cannot go back to a used number.">
          <Field label="Order"><Input inputMode="numeric" required value={next} onChange={numbers(setNext, 7)} className="w-28 text-center font-semibold tabular-nums" /></Field>
        </Setting>
      </Card>
    </form>
  );
}

const Setting = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => (
  <section className="grid gap-x-10 gap-y-3 p-5 lg:grid-cols-[320px_1fr]">
    <div><h2 className="font-semibold">{title}</h2><p className="mt-0.5 text-sm text-grey">{note}</p></div>
    <div className="grid content-start justify-items-start gap-3.5">{children}</div>
  </section>
);
