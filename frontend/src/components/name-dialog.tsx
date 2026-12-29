"use client";

import { Check } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button, Dialog, DialogActions, Field, FormError, Input, Segmented, useSubmit } from "./ui/kit";

/** One dialog for every list: a name and, for an existing entry, whether it is offered. */
export function NameDialog({ title, note, label, start = "", hidden, onSave, onClose }: {
  title: string; note?: ReactNode; label: string; start?: string; hidden?: boolean; onSave: (name: string, hidden: boolean) => Promise<unknown>; onClose: () => void;
}) {
  const [name, setName] = useState(start);
  const [hide, setHide] = useState(!!hidden);
  const { onSubmit, busy, error } = useSubmit(async () => { await onSave(name, hide); onClose(); });
  return (
    <Dialog title={title} note={note} onClose={onClose}>
      <form onSubmit={onSubmit}>
        <Field label={label}><Input autoFocus required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} /></Field>
        {hidden !== undefined && <div className="mt-5 flex items-center justify-between gap-4"><span className="text-sm"><b className="block font-medium">In the dropdown</b><span className="text-grey">Hidden names stay in the history</span></span><Segmented label="In the dropdown" value={hide ? 1 : 0} onChange={(v) => setHide(v === 1)} options={[{ value: 0, label: "Shown" }, { value: 1, label: "Hidden" }]} /></div>}
        <FormError>{error}</FormError>
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button type="submit" look="primary" icon={Check} busy={busy}>Save</Button></DialogActions>
      </form>
    </Dialog>
  );
}
