"use client";

import { Check, CircleCheck, Download, ScanLine } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { STEPS, stepName } from "@backend/lib/steps";
import { usePeriod } from "@/components/period";
import { Badge, Button, Card, CardHead, Choices, Code, Dialog, DialogActions, Empty, Filters, FormError, Loading, PageHead, Row, SearchBox, Segmented, Select, Table, Tile, usePages, useSubmit } from "@/components/ui/kit";
import { say } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { defectSheet } from "@/lib/sheets";
import { saveExcel } from "@/lib/export";
import { dayRange, dayTime, useNow, useSince } from "@/lib/format";
import { useKept } from "@/lib/keep";
import { useIsAdmin } from "@/lib/me";
import type { Defect } from "@/lib/types";
import { cn } from "@/lib/utils";

const SOLUTIONS = ["Repaired", "Part replaced", "No defect found"];
const Status = ({ status }: { status: Defect["status"] }) => <Badge tone={status === "held" ? "red" : "green"}>{status === "held" ? "Held" : "Closed"}</Badge>;

export default function DefectsPage() {
  const { from, to, query, picker } = usePeriod("defects", [{ label: "Week", days: 7 }, { label: "Month", days: 30 }, { label: "Year", days: 365 }], 30);
  const { data, error } = useApi<{ defects: Defect[] }>(`/api/defects?${query}`);
  const router = useRouter();
  const id = useSearchParams().get("id") ?? "";
  const wide = useWide();
  const [tab, setTab] = useKept<"held" | "closed" | "all">("defects-tab", "held");
  const [search, setSearch] = useKept("defects-search", "");
  const [type, setType] = useKept("defects-type", "");
  const [step, setStep] = useKept("defects-step", "");
  const all = data?.defects ?? [];
  const wanted = search.trim().toLowerCase();
  const list = all.filter((d) => (!wanted || `${d.display} ${d.code} ${d.foundByName} ${d.name}`.toLowerCase().includes(wanted)) && (!type || d.defectName === type) && (!step || d.step === Number(step)));
  const inTab = (value: string) => list.filter((d) => value === "all" || d.status === value);
  const shown = inTab(tab);
  const { rows, footer } = usePages(shown, "defects", 10);
  const names = [...new Set(all.map((d) => d.defectName))].sort();
  const picked = all.find((d) => d.id === id);
  // Beside the list there is always one open; on small screens the details open only after a click.
  const chosen = picked ?? (wide ? rows[0] : undefined);
  // The chosen defect is part of the address, so Back from its trace returns to it.
  const pick = (next: string) => router.replace(next ? `/defects?id=${next}` : "/defects", { scroll: false });

  return (
    <>
      <PageHead title="Defects">
        {picker}
        <Button icon={Download} disabled={!shown.length} onClick={() => saveExcel(defectSheet(shown, dayRange(from, to)))}>Excel</Button>
      </PageHead>
      {!data ? <Loading error={error} /> : (
        <div className={cn("grid items-start gap-4", chosen && "min-[87.5rem]:grid-cols-[minmax(0,1fr)_320px]")}>
          <Card>
            <Filters active={!!(search || type || step)} onClear={() => { setSearch(""); setType(""); setStep(""); }}>
              <Segmented label="Status" value={tab} onChange={setTab} options={([["held", "Held now"], ["closed", "Closed"], ["all", "All"]] as const).map(([value, label]) => ({ value, label: <>{label}<span className="text-grey tabular-nums">{inTab(value).length}</span></> }))} />
              <SearchBox aria-label="Search" placeholder="Code or employee" value={search} onChange={(event) => setSearch(event.target.value)} className="w-44.5" />
              <Select aria-label="Defect type" value={type} onChange={(event) => setType(event.target.value)} className="w-33.5"><option value="">All types</option>{names.map((name) => <option key={name}>{name}</option>)}</Select>
              <Select aria-label="Step" value={step} onChange={(event) => setStep(event.target.value)} className="w-31"><option value="">All steps</option>{STEPS.map((s) => <option key={s.no} value={s.no}>{s.no}. {s.name}</option>)}</Select>
            </Filters>
            {rows.length ? (
              <Table head={["Code", "Defect", "Found at", "Found by", "Status", ""]}>
                {rows.map((d) => (
                  <Row key={d.id} onOpen={() => pick(d.id)} className={d.id === chosen?.id ? "bg-tint hover:bg-tint" : undefined}>
                    <td><button type="button" onClick={() => pick(d.id)}><Code>{d.display}</Code></button></td>
                    <td className="font-medium">{d.defectName}</td>
                    <td><span className="block">{d.step}. {stepName(d.step)}</span><span className="block text-sm text-grey">{dayTime(d.foundAt)}</span></td>
                    <td className="whitespace-nowrap text-ink2">{d.foundByName}</td>
                    <td className="state"><Status status={d.status} /></td>
                  </Row>
                ))}
              </Table>
            ) : <Empty icon={CircleCheck} title={search || type || step ? "No defect matches" : tab === "held" ? "Nothing is held now" : "No defects in this period"} />}
            {footer}
          </Card>
          {chosen && (wide
            ? <Card key={chosen.id} className="sticky top-25"><CardHead title="Details"><Status status={chosen.status} /></CardHead><div className="p-5"><Details defect={chosen} /></div></Card>
            : <Dialog key={chosen.id} title="Details" onClose={() => pick("")}><Details defect={chosen} /></Dialog>)}
        </div>
      )}
    </>
  );
}

const WIDE = "(min-width: 1400px)";
const useWide = () => useSyncExternalStore(
  (notify) => { const query = matchMedia(WIDE); query.addEventListener("change", notify); return () => query.removeEventListener("change", notify); },
  () => matchMedia(WIDE).matches, () => true,
);

function Details({ defect: d }: { defect: Defect }) {
  const now = useNow();
  const since = useSince();
  const admin = useIsAdmin();
  const [closing, setClosing] = useState(false);
  const { data } = useApi<{ workedBefore: { step: number; employeeName: string }[] }>(`/api/defects/${d.id}`);
  const people = [...Map.groupBy(data?.workedBefore ?? [], (w) => w.employeeName)].map(([name, rows]) => ({ name, steps: [...new Set(rows.map((r) => r.step))] }));
  return (
    <>
      <div className="grid gap-3.5">
        <div><Code className="text-lg text-ink">{d.display}</Code><p className="text-grey">{d.name}</p></div>
        <Tile label="Defect">{d.defectName}</Tile>
        <Tile label="Description">{d.description}</Tile>
        <div className="grid grid-cols-2 gap-3.5">
          <Tile label="Found by">{d.foundByName}</Tile><Tile label="Found at">{dayTime(d.foundAt)}</Tile>
          {d.status === "held" ? <><Tile label="Held at">Step {d.step}</Tile><Tile label="Held for">{since(d.foundAt, now)}</Tile></>
            : <><Tile label="Solved">{d.solution}</Tile><Tile label="Closed">{dayTime(d.closedAt!)}</Tile><Tile label="Closed by" className="col-span-2">{d.closedByName}</Tile></>}
        </div>
        <div className="rounded-xl bg-subtle p-3.5">
          <p className="text-sm font-medium">Worked on it before</p>
          {people.length ? people.map(({ name, steps }) => <p key={name} className="mt-1 text-sm text-grey">{steps.length > 1 ? "Steps" : "Step"} {steps.join(", ")}: {name}</p>) : <p className="mt-1 text-sm text-grey">{data ? "Nobody yet" : "Loading"}</p>}
        </div>
        <div className="grid gap-2.5">
          {admin && d.status === "held" && <Button look="primary" icon={Check} onClick={() => setClosing(true)}>Close Defect</Button>}
          <Link href={`/trace?code=${d.code}`} className="inline-flex h-10 items-center justify-center gap-2 rounded-full border border-primary/30 bg-white font-medium text-primary shadow-card transition hover:border-primary/60"><ScanLine className="size-4.5" />Full Trace</Link>
        </div>
      </div>
      {closing && <CloseDialog defect={d} onClose={() => setClosing(false)} />}
    </>
  );
}

function CloseDialog({ defect: d, onClose }: { defect: Defect; onClose: () => void }) {
  const [solution, setSolution] = useState("");
  const { onSubmit, busy, error } = useSubmit(async () => {
    if (!solution) throw new Error("Choose how the defect was solved.");
    await send("POST", `/api/defects/${d.id}/close`, { solution });
    say(`Defect closed. The instrument is back at Step ${d.step}.`);
    onClose();
  });
  return (
    <Dialog title="Close Defect" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <div className="rounded-2xl bg-subtle p-4"><Code className="text-xl">{d.display}</Code><p className="mt-1 text-ink2">{d.defectName}</p></div>
        <p className="mt-5 mb-2 text-sm font-medium">How was it solved?</p>
        <Choices label="How was it solved?" value={solution} onChange={setSolution} options={SOLUTIONS.map((s) => ({ value: s, label: s }))} />
        <p className="mt-4 text-sm text-grey">The instrument goes back to Step {d.step}, {stepName(d.step)}.</p>
        <FormError>{error}</FormError>
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button type="submit" look="primary" icon={Check} busy={busy}>Close Defect</Button></DialogActions>
      </form>
    </Dialog>
  );
}
