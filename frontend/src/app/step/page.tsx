"use client";

import { ArrowRight, Check, ChevronLeft, ChevronRight, ListChecks, LogOut, Nfc, PackageOpen, Plus, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { readCode } from "@backend/lib/code";
import { addDays, dayOf } from "@backend/lib/dates";
import { stepName } from "@backend/lib/steps";
import { AccountDialog } from "@/components/account-dialog";
import { AddCode } from "@/components/add-code";
import { Brand } from "@/components/brand";
import { typing } from "@/components/finder";
import { Mark } from "@/components/marks";
import { Waiting } from "@/components/status";
import { Avatar, Badge, Button, Card, Choices, Code, Dialog, DialogActions, Empty, Field, FormError, IconButton, Loading, Select, TextArea, useSubmit } from "@/components/ui/kit";
import { say, sayError } from "@/components/ui/toast";
import { send, useApi } from "@/lib/api";
import { clockTime, count, dueIn, duration, fullDay, initials, smartTime, useBreak, useNow, useSettings, useSince } from "@/lib/format";
import { useLogout, useSession } from "@/lib/session";
import type { Instrument, MyStep, MyWork, Profile, Registration } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function StepPage() {
  const user = useSession("employee");
  const logout = useLogout();
  const [account, setAccount] = useState(false);
  if (!user) return <main className="p-7"><Loading /></main>;
  return (
    <div className="flex min-h-dvh flex-col">
      <title>My Step | SSI Mudra Tracking</title>
      <header className="flex items-center justify-between gap-3 border-b border-white/80 bg-white/55 px-4 py-2.5 shadow-[0_1px_0_rgb(15_23_41/0.06)] sm:px-7">
        <Brand square />
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setAccount(true)} title="My account" className="flex items-center gap-2.5 rounded-full py-1 pr-3 pl-1 text-left hover:bg-subtle"><Avatar solid>{initials(user.name)}</Avatar><span className="font-semibold max-sm:hidden">{user.name}</span></button>
          <Button icon={LogOut} onClick={logout} className="max-sm:px-3"><span className="max-sm:sr-only">Log out</span></Button>
        </div>
      </header>
      {user.steps.length ? <MyStepView user={user} /> : <Card className="m-auto max-w-lg"><Empty icon={PackageOpen} title="No step is assigned to you yet">Ask the administrator to choose your steps.</Empty></Card>}
      {account && <AccountDialog user={user} onClose={() => setAccount(false)} />}
    </div>
  );
}

function MyStepView({ user }: { user: Profile }) {
  const [picked, setPicked] = useState(user.steps[0]);
  const step = user.steps.includes(picked) ? picked : user.steps[0];
  const { data, error } = useApi<MyStep>(`/api/steps/${step}`);
  const { codesAtStep1 } = useSettings();
  const now = useNow();
  const since = useSince();
  const pause = useBreak();
  const [scan, setScan] = useState("");
  const [found, setFound] = useState("");
  const [defective, setDefective] = useState<Instrument | null>(null);
  const [open, setOpen] = useState<"held" | "work" | "add" | null>(null);
  const scanBox = useRef<HTMLInputElement>(null);
  // A tap somewhere else takes the cursor out of the scan box. The first key of the next scan brings it back.
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey || typing(document.activeElement) || document.querySelector("dialog[open]")) return;
      scanBox.current?.focus();
      scanBox.current?.select();
    };
    addEventListener("keydown", press, true);
    return () => removeEventListener("keydown", press, true);
  }, []);

  const arrive = async (code: string) => {
    const { display } = await send<{ display: string }>("POST", `/api/steps/${step}/arrive`, { code });
    say(`${display} arrived. You are working on it now.`);
  };
  const complete = async (i: Instrument) => {
    await send("POST", `/api/steps/${step}/complete`, { code: i.code });
    say(step === 16 ? `${i.display} received in store.` : `${i.display} completed. It now waits at Step ${step + 1}.`);
    scanBox.current?.focus();
  };
  const { onSubmit, busy } = useSubmit(async () => {
    const read = readCode(scan);
    const mine = typeof read !== "string" && data?.mine.find((i) => i.code === read.key);
    if (mine) {
      // Already in hand: show it, and let the person decide between Completed and Defective.
      setFound(mine.code);
      setScan("");
      document.getElementById(mine.code)?.scrollIntoView({ block: "center", behavior: "smooth" });
      say("You have this one. Press Completed or Defective.");
    } else {
      setFound("");
      try { await arrive(scan); setScan(""); } catch (err) { sayError(err); }
    }
    // Ready for the next scan; a wrong code is selected so the next one replaces it.
    requestAnimationFrame(() => { scanBox.current?.focus(); scanBox.current?.select(); });
  });

  return (
    <main className="mx-auto flex w-full max-w-[1320px] flex-1 flex-col gap-5 p-4 sm:px-7 sm:py-5">
      {/* Where the person stands and the scan box: the one strong thing on this page. */}
      <section className="rounded-[28px] bg-[linear-gradient(112deg,#22357c,#283f8f_45%,#1f5a7e)] p-4 shadow-[0_22px_44px_-26px_rgb(24_38_92/0.9)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h1 aria-label={`Step ${step}. ${stepName(step)}`} className={cn("text-white", user.steps.length > 1 && "sr-only")}><span className="block text-white/90">Step {step}</span><span className="block text-2xl font-semibold tracking-[-0.025em]">{stepName(step)}</span></h1>
          {user.steps.length > 1 && (
            <div role="radiogroup" aria-label="Step" className="flex max-w-full gap-2 overflow-x-auto [scrollbar-width:none]">
              {user.steps.map((no) => {
                const total = data?.openByStep.find((s) => s.step === no)?.open ?? 0;
                return (
                  <button key={no} type="button" role="radio" aria-checked={no === step} onClick={() => { setPicked(no); setFound(""); }}
                    className={cn("flex min-h-15 items-center gap-3.5 rounded-2xl px-4.5 py-2 text-left whitespace-nowrap transition focus-visible:outline-white", no === step ? "bg-white text-ink" : "bg-white/14 text-white hover:bg-white/22")}>
                    <span><span className={cn("block text-sm", no === step ? "text-grey" : "text-white")}>Step {no}</span><span className="block text-lg leading-6 font-semibold tracking-[-0.01em]">{stepName(no)}</span></span>
                    {total > 0 && <span className={cn("grid size-7 place-items-center rounded-full text-sm font-semibold", no === step ? "bg-primary text-white" : "bg-white text-primary")} title="In your hands"><span className="sr-only">, in your hands: </span>{total}</span>}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2.5">
            {pause && <Badge tone="amber">{pause}, clocks are stopped</Badge>}
            {data && data.held.length > 0 && <Button look="dangerOutline" icon={TriangleAlert} className="h-11.5 border-white" onClick={() => setOpen("held")}>{data.held.length} held</Button>}
            <Button icon={ListChecks} className="h-11.5" onClick={() => setOpen("work")}>{data?.today.completed ? `${data.today.completed} completed today` : "My completed work"}</Button>
            {step === 1 && codesAtStep1 && <Button icon={Plus} className="h-11.5 text-primary" onClick={() => setOpen("add")}>Add Code</Button>}
          </div>
        </div>

        <form onSubmit={onSubmit} className="relative mt-4 sm:mt-5">
          <label>
            <span className="sr-only">Code on the instrument</span>
            <Nfc className="pointer-events-none absolute top-1/2 left-5 size-7 -translate-y-1/2 text-primary max-sm:left-4 max-sm:size-6" />
            {/* A reader types the code and presses Enter. inputMode none would block typing by hand, so it is not used. */}
            <input ref={scanBox} autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} value={scan} onChange={(event) => setScan(event.target.value)} placeholder="Scan or type a code"
              className="h-18 w-full rounded-[20px] bg-white pr-28 pl-13 font-mono text-xl font-medium outline-none placeholder:font-sans placeholder:font-normal placeholder:text-grey focus:ring-4 focus:ring-white/35 max-sm:h-16 max-sm:text-lg sm:pr-44 sm:pl-16" />
          </label>
          <Button type="submit" look="primary" size="lg" icon={ArrowRight} busy={busy} disabled={!scan.trim()} className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-[14px] max-sm:h-11.5 max-sm:px-4 max-sm:text-base max-sm:[&_svg]:hidden">Arrived</Button>
        </form>
      </section>

      {!data ? <Loading error={error} /> : (
        <div className="grid flex-1 items-start gap-x-5 gap-y-6 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <section>
            <ListTitle title="Working on now" total={data.mine.length} note={data.today.completed > 0 && `Your average today: ${duration(data.today.averageMs)}`} />
            {data.mine.length ? (
              <ul className="grid gap-3.5">
                {data.mine.map((i) => (
                  <li key={i.code} id={i.code} className={cn("glass rounded-[24px] p-4 transition sm:p-5", i.code === found && "bg-white ring-4 ring-primary/30")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><Code className="text-2xl text-ink max-lg:text-xl">{i.display}</Code><p className="mt-1 text-lg text-ink2 max-sm:text-base">{i.name}</p></div>
                      <p className="text-right text-sm whitespace-nowrap text-grey"><b className="block text-2xl font-semibold tracking-[-0.025em] text-ink">{since(i.since, now)}</b>since {smartTime(i.since, now)}</p>
                    </div>
                    <div className="mt-4 grid grid-cols-[1.7fr_1fr] gap-3">
                      <Button look="success" size="lg" icon={Check} aria-label={`${i.display} completed`} className="h-15 rounded-2xl px-3 text-lg" onClick={() => complete(i)}>Completed</Button>
                      <Button look="dangerOutline" size="lg" icon={TriangleAlert} aria-label={`${i.display} defective`} className="h-15 rounded-2xl px-3" onClick={() => setDefective(i)}>Defective</Button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <Card className="rounded-[24px]"><Empty icon={Nfc} title="Nothing in your hands">Scan an instrument, or press Arrived in the list.</Empty></Card>}
          </section>
          <section>
            <ListTitle title="Waiting for you" total={data.waiting.length} />
            <Card className="rounded-[24px]">
              {data.waiting.length ? (
                <ul className="divide-y divide-line">
                  {data.waiting.map((i) => (
                    <li key={i.code} className="flex items-center gap-4 py-3.5 pr-4 pl-5 max-sm:pl-4">
                      <Mark look="waiting" className="size-3.5" />
                      <div className="min-w-0 flex-1"><Code className="text-lg text-ink max-lg:text-base">{i.display}</Code><p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink2">{i.name}<Waiting instrument={i} now={now} /></p></div>
                      <Button look="outline" size="lg" className="rounded-2xl px-5" aria-label={`${i.display} arrived`} onClick={() => arrive(i.code)}>Arrived</Button>
                    </li>
                  ))}
                </ul>
              ) : <Empty icon={PackageOpen} title="Nothing is waiting">{step > 1 ? `Instruments show here when Step ${step - 1} is completed.` : codesAtStep1 ? "Press Add Code to start with a new instrument." : "New instruments show here when the administrator adds their code."}</Empty>}
            </Card>
          </section>
          {defective && <DefectiveDialog step={step} instrument={defective} types={data.defectTypes} onClose={() => setDefective(null)} />}
          {open === "held" && (
            <Dialog title="Held instruments" note={`${count(data.held.length, "instrument")} at Step ${step}. The administrator closes the defect.`} onClose={() => setOpen(null)}>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {data.held.map((i) => <li key={i.code} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"><span><Code className="text-ink">{i.display}</Code><span className="block text-sm text-grey">{i.name}</span></span><span className="text-right"><span className="block font-medium text-danger-ink">{i.defectName}</span><span className="block text-sm text-grey">Since {smartTime(i.since, now)}</span></span></li>)}
              </ul>
            </Dialog>
          )}
        </div>
      )}
      {open === "work" && <WorkDialog onClose={() => setOpen(null)} />}
      {open === "add" && <RegisterDialog onClose={() => { setOpen(null); requestAnimationFrame(() => scanBox.current?.focus()); }} />}
    </main>
  );
}

const ListTitle = ({ title, total, note }: { title: string; total: number; note?: ReactNode }) => (
  <header className="mb-3 flex min-h-8 items-center gap-2.5 px-1">
    <h2 className="text-lg font-semibold tracking-[-0.015em]">{title}</h2>
    <span className="grid h-7 min-w-7 place-items-center rounded-full bg-white px-1.5 text-sm font-semibold text-primary shadow-card">{total}</span>
    {note && <p className="ml-auto text-ink2 max-sm:text-sm">{note}</p>}
  </header>
);

/** What the employee completed, day by day. */
function WorkDialog({ onClose }: { onClose: () => void }) {
  const [today] = useState(() => dayOf(Date.now()));
  const [day, setDay] = useState(today);
  const { data, error } = useApi<MyWork>(`/api/my-work?day=${day}`);
  return (
    <Dialog wide title="My completed work" onClose={onClose}>
      <div className="mb-4 flex items-center justify-between rounded-xl bg-subtle p-2">
        <IconButton icon={ChevronLeft} label="Day before" className="size-11" onClick={() => setDay(addDays(day, -1))} />
        <p className="text-center"><b className="block font-semibold">{day === today ? "Today" : fullDay(day)}</b><span className="text-sm text-grey">{data ? count(data.tickets.length, "step") + " completed" : "Loading"}</span></p>
        <IconButton icon={ChevronRight} label="Day after" className="size-11 disabled:opacity-30" disabled={day === today} onClick={() => setDay(addDays(day, 1))} />
      </div>
      {error ? <Loading error={error} /> : data && (data.tickets.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {data.tickets.map((t) => <li key={`${t.code}-${t.arrivedAt}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"><span><Code className="text-ink">{t.display}</Code><span className="block text-sm text-grey">Step {t.step}, {t.name}</span></span><span className="text-right text-sm text-grey tabular-nums"><b className="block text-base font-medium text-ink">{duration(t.workedMs)}</b>{clockTime(t.arrivedAt)} to {clockTime(t.endedAt!)}</span></li>)}
        </ul>
      ) : <Empty icon={ListChecks} title="Nothing completed on this day" />)}
    </Dialog>
  );
}

/** Adding a code at Step 1, when the administrator allows it. The ticket opens at once. */
function RegisterDialog({ onClose }: { onClose: () => void }) {
  const { data, error } = useApi<Registration>("/api/steps/1/codes");
  const now = useNow();
  const [picked, setPicked] = useState(0);
  const order = data?.orders.find((o) => o.no === picked) ?? data?.orders[0];
  return (
    <Dialog title="Add Code" note="The instrument starts at Step 1 with you." onClose={onClose}>
      {!data ? <Loading error={error} /> : !order ? <Empty icon={PackageOpen} title="No order needs a code">Ask the administrator to make a new order.</Empty> : (
        <div className="grid gap-4">
          <Field label="Order"><Select value={order.no} onChange={(event) => setPicked(Number(event.target.value))}>{data.orders.map((o) => <option key={o.no} value={o.no}>Order {o.no}, {o.left} left, due {dueIn(o.dueDate, now).text}</option>)}</Select></Field>
          <AddCode memory="step-1" picture={false} types={data.types} instruments={data.instruments} button="Save and Start"
            onSave={async (entry) => { const { display } = await send<{ display: string }>("POST", "/api/steps/1/codes", { ...entry, orderNo: order.no }); say(`${display} added. You are working on it now.`); }} />
        </div>
      )}
    </Dialog>
  );
}

function DefectiveDialog({ step, instrument, types, onClose }: { step: number; instrument: Instrument; types: MyStep["defectTypes"]; onClose: () => void }) {
  const [type, setType] = useState("");
  const [description, setDescription] = useState("");
  const { onSubmit, busy, error } = useSubmit(async () => {
    if (!type) throw new Error("Choose what the defect is.");
    await send("POST", `/api/steps/${step}/defective`, { code: instrument.code, defectTypeId: type, description });
    say(`${instrument.display} is held as defective.`);
    onClose();
  });
  return (
    <Dialog wide title="Mark as Defective" onClose={onClose}>
      <form onSubmit={onSubmit}>
        <div className="grid gap-3 rounded-xl bg-subtle p-4 sm:grid-cols-3">
          <div><p className="text-sm text-grey">Code</p><Code className="text-ink">{instrument.display}</Code></div>
          <div><p className="text-sm text-grey">Instrument</p><p className="font-medium">{instrument.name}</p></div>
          <div><p className="text-sm text-grey">Step</p><p className="font-medium">{step}. {stepName(step)}</p></div>
        </div>
        <p className="mt-4 mb-2 text-sm font-medium">What is the defect?</p>
        <Choices label="What is the defect?" value={type} onChange={setType} options={types.map((t) => ({ value: t.id, label: t.name }))} />
        <Field label="Describe it in a few words" className="mt-4"><TextArea required minLength={3} maxLength={500} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Where it is and how it looks" /></Field>
        <p className="mt-4 flex items-center gap-2.5 rounded-field bg-warning-bg px-3.5 py-2.5 text-sm text-warning"><TriangleAlert className="size-4.5 shrink-0" />This instrument is held at Step {step} until the defect is closed.</p>
        <FormError>{error}</FormError>
        <DialogActions><Button size="lg" onClick={onClose}>Cancel</Button><Button type="submit" size="lg" look="danger" icon={TriangleAlert} busy={busy}>Mark Defective</Button></DialogActions>
      </form>
    </Dialog>
  );
}
