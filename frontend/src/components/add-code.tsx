"use client";

import { Check } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { readCode } from "@backend/lib/code";
import { fullDay } from "@/lib/format";
import { useKept } from "@/lib/keep";
import type { CatalogItem, InstrumentType } from "@/lib/types";
import { InstrumentBack } from "./instrument-back";
import { Button, Field, FormError, Input, Select, useSubmit } from "./ui/kit";

/**
 * "spd291220268792" becomes "SPD M29122026 8792" while typing. A letter after the numbers starts a new
 * code, so a scan always replaces what is in the box.
 */
export function shapeCode(text: string): string {
  const [, letters, digits] = text.toUpperCase().replace(/[^A-Z0-9]/g, "").match(/([A-Z]*)(\d*)$/)!;
  if (!digits) return letters.length > 3 && letters[3] === "M" ? `${letters.slice(0, 3)} M` : letters.slice(0, 3);
  if (letters.length < 3) return letters + digits.slice(0, 12);
  return `${letters.slice(0, 3)} M${digits.slice(0, 8)}${digits.length > 8 ? ` ${digits.slice(8, 12)}` : ""}`;
}

/** Type, instrument and the code from its back. One box takes typing and the RFID reader. */
export function AddCode({ memory, types, instruments, onSave, button = "Save Code", picture = true }: {
  /** The type and instrument chosen last are kept under this name. */
  memory: string;
  types: InstrumentType[]; instruments: CatalogItem[]; button?: string; picture?: boolean;
  onSave: (entry: { typeId: string; instrumentId: string; code: string }) => Promise<unknown>;
}) {
  const [typeId, setTypeId] = useKept(`${memory}-type`, "");
  const [instrumentId, setInstrumentId] = useKept(`${memory}-instrument`, "");
  const [text, setText] = useState("");
  const codeBox = useRef<HTMLInputElement>(null);
  const read = readCode(text);
  const { onSubmit, busy, error, setError } = useSubmit(async () => {
    if (!typeId) throw new Error("Choose the instrument type first.");
    if (!instrumentId) throw new Error("Choose the instrument.");
    if (typeof read === "string") { codeBox.current?.focus(); throw new Error(text ? read : "Enter or scan the code."); }
    await onSave({ typeId, instrumentId, code: read.display });
    // The next one often has the same short name and date: only its number is left to type.
    setText(read.display.slice(0, -5));
    codeBox.current?.focus();
  });
  // Ready for the reader when the instrument was chosen before.
  useEffect(() => { if (instrumentId) codeBox.current?.focus(); }, [instrumentId]);

  const [, short = "", date = "", number = ""] = text.match(/^([A-Z]{0,3}) ?M?(\d{0,8}) ?(\d{0,4})$/) ?? [];
  const wrongDate = date.length === 8 && typeof readCode(`AAA M${date} 0000`) === "string";
  const hint = wrongDate ? <b className="font-medium text-danger-ink">This is not a real date</b>
    : typeof read !== "string" ? <b className="font-medium text-success">{`Dated ${fullDay(read.date)}, number ${read.number}. Press Enter to save.`}</b>
    : text.length > 4 && number.length < 4 && date.length === 8 ? "Now the last 4 numbers"
    : "3 letters, the date and 4 numbers. The spaces and the M come by themselves.";
  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <Field label="Instrument type">
        <Select value={typeId} onChange={(event) => { setTypeId(event.target.value); setInstrumentId(""); setError(""); }}>
          <option value="" disabled>Choose a type</option>
          {types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </Select>
      </Field>
      <Field label="Instrument">
        <Select value={instrumentId} disabled={!typeId} onChange={(event) => { setInstrumentId(event.target.value); setError(""); }}>
          <option value="" disabled>{typeId ? "Choose an instrument" : "Choose the type first"}</option>
          {instruments.filter((i) => i.typeId === typeId && !i.hidden).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
        </Select>
      </Field>
      <Field label="Code on the back" note={hint}>
        <Input ref={codeBox} value={text} placeholder="Type or scan the code" autoCapitalize="characters" spellCheck={false} className="h-12 font-mono text-[17px] font-medium placeholder:font-sans placeholder:text-base placeholder:font-normal"
          onChange={(event) => {
            const { value, selectionStart } = event.target;
            setError("");
            // Changing something in the middle must not move the cursor, so it is put in shape when leaving the box.
            setText(selectionStart === value.length ? shapeCode(value) : value.toUpperCase());
          }}
          onBlur={() => setText(shapeCode(text))} />
      </Field>
      {picture && <div className="grid justify-items-center rounded-xl bg-subtle p-3.5 max-lg:hidden [@media(max-height:760px)]:hidden"><InstrumentBack short={short} date={date} number={number} /></div>}
      <div><FormError>{error}</FormError><Button type="submit" look="primary" icon={Check} busy={busy} className="w-full">{button}</Button></div>
    </form>
  );
}
