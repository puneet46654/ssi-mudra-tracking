"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useRef } from "react";
import { STEPS } from "@backend/lib/steps";
import { count, useSince } from "@/lib/format";
import type { Dashboard, Instrument, StepCount } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LOOK_ORDER, lookOf, Mark } from "./marks";
import { useTip } from "./tip";

type Item = Dashboard["instruments"][number];
const PILE = 18;
const pile = (items: Item[]) => [...items].sort((a, b) => LOOK_ORDER.indexOf(lookOf(a)) - LOOK_ORDER.indexOf(lookOf(b)) || (a.since > b.since ? 1 : -1));

/**
 * The production line: 16 stations on one track, with a mark for every instrument piled up where it is.
 * A high pile is a bottleneck. When an instrument moves on, its mark glides to the next station.
 */
export function LineBoard({ steps, instruments, now, onOpen }: { steps: StepCount[]; instruments: Item[]; now: number; onOpen: (step: number) => void }) {
  const router = useRouter();
  const since = useSince();
  const tip = useTip();
  const board = useRef<HTMLOListElement>(null);
  const places = useRef<{ width: number; at: Map<string, [number, number]> }>({ width: 0, at: new Map() });
  const layout = instruments.map((i) => `${i.code}${i.step}${lookOf(i)}`).join();

  useLayoutEffect(() => {
    const box = board.current!.getBoundingClientRect();
    const before = places.current;
    const move = before.width === box.width && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const at = new Map<string, [number, number]>();
    for (const node of board.current!.querySelectorAll<HTMLElement>("[data-code]")) {
      const { x, y } = node.getBoundingClientRect();
      const old = before.at.get(node.dataset.code!);
      at.set(node.dataset.code!, [x - box.x, y - box.y]);
      if (!move) continue;
      if (!old) node.animate([{ transform: "scale(0)" }, { transform: "none" }], { duration: 400, easing: "ease-out" });
      else if (Math.hypot(old[0] - x + box.x, old[1] - y + box.y) > 2) node.animate([{ transform: `translate(${old[0] - x + box.x}px, ${old[1] - y + box.y}px)` }, { transform: "none" }], { duration: 900, easing: "cubic-bezier(0.65, 0, 0.35, 1)" });
    }
    places.current = { width: box.width, at };
  }, [layout]);

  const pointed = instruments.find((i) => `${i.code}${i.step}` === tip.id);
  return (
    <>
      <ol ref={board} aria-label="The line, Step 1 to 16" className="grid py-2 sm:grid-cols-4 sm:gap-3 sm:p-3 min-[72rem]:grid-cols-8 min-[72rem]:max-[88rem]:gap-x-2">
        {steps.map((s) => {
          const here = pile(instruments.filter((i) => i.step === s.no));
          const late = here.some((i) => i.tooLong);
          const words = [s.progress && `${s.progress} working`, s.waiting && `${s.waiting} waiting`, s.held && `${s.held} held`].filter(Boolean).join(", ") || "empty";
          return (
            <li key={s.no} className={cn("group relative grid items-center gap-x-3.5 px-4 transition [grid-template:'no_name_marks_count'_minmax(54px,auto)_/_auto_1fr_auto_auto] sm:gap-x-2 sm:rounded-2xl sm:border sm:px-3 sm:pt-3 min-[72rem]:max-[88rem]:px-2.5 sm:[grid-template:'no_count'_auto_'name_name'_auto_'marks_marks'_1fr_/_1fr_auto]",
              here.length ? "sm:border-line sm:bg-white sm:shadow-card" : "sm:border-transparent", s.held ? "sm:border-held/35 sm:bg-[#fef8f7]" : late && "sm:border-wait/50 sm:bg-[#fffaf0]", "sm:hover:border-primary/45 sm:hover:bg-white sm:hover:shadow-lift")}>
              <button type="button" aria-label={`Step ${s.no}, ${s.name}: ${words}`} onClick={() => onOpen(s.no)} className="absolute inset-0 rounded-2xl -outline-offset-2" />
              <span aria-hidden className="pointer-events-none relative grid place-items-center [grid-area:no] max-sm:self-stretch sm:justify-self-start">
                {/* On a phone the track runs down, through the numbers. */}
                <i className={cn("absolute left-1/2 w-1 -translate-x-1/2 bg-belt sm:hidden", s.no === 1 ? "top-1/2" : "top-0", s.no === 16 ? "bottom-1/2" : "bottom-0")} />
                <span className={cn("relative grid size-7 place-items-center rounded-full text-sm font-semibold tabular-nums transition sm:size-6.5 sm:text-xs", here.length ? "bg-primary text-white" : "bg-[#e3e8f3] text-grey")}>{s.no}</span>
              </span>
              <span aria-hidden className={cn("pointer-events-none min-w-4 text-right text-xl [grid-area:count] sm:text-2xl sm:leading-7", here.length ? "font-semibold tracking-[-0.03em]" : "text-grey/55")}>{here.length}</span>
              <span aria-hidden className="pointer-events-none min-w-0 [grid-area:name] sm:mt-2">
                <span className={cn("block text-sm leading-[17px] font-medium min-[72rem]:max-[88rem]:text-[13px]", !here.length && "text-ink2")}>{s.name}</span><span className="mt-0.5 block text-xs text-grey">{s.department}</span>
              </span>
              {/* The marks stand on the belt that runs through all stations. */}
              <span aria-hidden className="pointer-events-none flex flex-wrap-reverse content-start [grid-area:marks] max-sm:max-w-28 max-sm:justify-end sm:-mx-0.5 sm:min-h-14 sm:self-end sm:content-start sm:pb-[17px]">
                {here.slice(0, PILE).map((i) => (
                  <span key={i.code} data-code={i.code} {...tip.over(`${i.code}${i.step}`)} onClick={() => router.push(`/trace?code=${i.code}`)} className="pointer-events-auto relative z-1 cursor-pointer p-0.5 transition-[scale] hover:scale-135 pointer-coarse:pointer-events-none"><Mark look={lookOf(i)} className="sm:size-3.5" /></span>
                ))}
                {here.length > PILE && <span className="px-1 text-xs leading-4.5 font-medium text-grey">+{here.length - PILE}</span>}
              </span>
              <i aria-hidden className={cn("pointer-events-none absolute bottom-3 h-1 bg-belt max-sm:hidden", s.no === 1 ? "left-3 rounded-l-full" : "-left-[13px]", s.no === 16 ? "right-3 rounded-r-full" : "-right-[13px]")} />
            </li>
          );
        })}
      </ol>
      {tip.bubble(pointed && <><b className="font-mono">{pointed.display}</b>{pointed.name}<br />{stateWords(pointed, since(pointed.since, now))}</>)}
    </>
  );
}

const stateWords = (i: Instrument, time: string) => (i.state === "held" ? `Held ${time}: ${i.defectName}` : i.state === "progress" ? `With ${i.employeeName}, ${time}` : `Waiting ${time}`);

/** The same line in one low row, for the instruments of one order. */
export function LineStrip({ instruments }: { instruments: Instrument[] }) {
  const tip = useTip();
  const stations = [...STEPS.map((s) => ({ id: String(s.no), name: `Step ${s.no}. ${s.name}`, items: instruments.filter((i) => i.state !== "done" && i.step === s.no) })), { id: "Store", name: "In store", items: instruments.filter((i) => i.state === "done") }];
  const pointed = stations.find((s) => s.id === tip.id);
  return (
    <div className="px-5 pt-3.5 pb-4.5 max-md:hidden">
      <ol aria-label="Where the instruments are" className="flex">
        {stations.map(({ id, name, items }, n) => {
          const done = id === "Store";
          return (
            <li key={id} {...tip.over(id)} aria-label={`${name}: ${items.length}`} className={cn("relative flex flex-col items-start justify-end", !done && "flex-1")}>
              <span aria-hidden className="mb-1.5 flex min-h-5 items-end gap-0.5">
                {done ? items.length > 0 && <b className="px-1 text-sm font-semibold text-success">{items.length}</b>
                  : items.length > 4 ? <b className="flex items-center gap-1 text-sm font-semibold"><Mark look={lookOf(items[0])} className="size-2.5" />{items.length}</b>
                  : pile(items as Item[]).map((i) => <Mark key={i.code} look={lookOf(i)} className="size-2.5" />)}
              </span>
              {n < stations.length - 1 && <i aria-hidden className="absolute right-0 bottom-3 left-0 h-1 bg-belt" />}
              <span aria-hidden className={cn("relative grid h-7 min-w-7 place-items-center rounded-full text-xs font-semibold tabular-nums", done && "px-3", items.length ? (done ? "bg-success text-white" : "bg-primary text-white") : "bg-[#e3e8f3] text-grey")}>{id}</span>
            </li>
          );
        })}
      </ol>
      {tip.bubble(pointed && <><b>{count(pointed.items.length, "instrument")}</b>{pointed.name}</>)}
    </div>
  );
}

