"use client";

import { useState } from "react";
import { addDays, dayOf } from "@backend/lib/dates";
import { useKept } from "@/lib/keep";
import { Input, Segmented } from "./ui/kit";

/** Date range: quick choices; any two dates with Custom. */
export function usePeriod(key: string, choices: { label: string; days: number }[], start: number) {
  const [today] = useState(() => dayOf(Date.now()));
  const [range, setRange] = useKept(`${key}-period`, { days: start, from: addDays(today, 1 - start), to: today });
  const picker = (
    <>
      <Segmented label="Period" value={range.days} onChange={(days) => setRange(days ? { days, from: addDays(today, 1 - days), to: today } : { ...range, days })} options={[...choices.map(({ label, days }) => ({ value: days, label })), { value: 0, label: "Custom" }]} />
      {range.days === 0 && <div className="flex items-center gap-2">
        <Input type="date" aria-label="From" className="w-37" max={range.to} value={range.from} onChange={(event) => event.target.value && setRange({ ...range, days: 0, from: event.target.value })} />
        <span className="text-grey">to</span>
        <Input type="date" aria-label="To" className="w-37" min={range.from} max={today} value={range.to} onChange={(event) => event.target.value && setRange({ ...range, days: 0, to: event.target.value })} />
      </div>}
    </>
  );
  return { from: range.from, to: range.to, query: `from=${range.from}&to=${range.to}`, picker };
}
