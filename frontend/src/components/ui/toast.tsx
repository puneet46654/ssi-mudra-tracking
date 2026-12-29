"use client";

import { CircleAlert, CircleCheck, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

type Toast = { id: number; text: string; bad: boolean };
let toasts: Toast[] = [];
const NONE: Toast[] = [];
let next = 1;
const listeners = new Set<() => void>();
const change = (list: Toast[]) => { toasts = list; listeners.forEach((notify) => notify()); };
const close = (id: number) => change(toasts.filter((toast) => toast.id !== id));

/** Short message at the bottom of the screen. Errors stay longer. */
export function say(text: string, bad = false) {
  const id = next++;
  change([...toasts.slice(-1), { id, text, bad }]);
  setTimeout(() => close(id), bad ? 7000 : 3500);
}
export const sayError = (err: unknown) => say(err instanceof Error ? err.message : "Something went wrong. Please try again.", true);

export function Toasts() {
  const list = useSyncExternalStore((notify) => { listeners.add(notify); return () => listeners.delete(notify); }, () => toasts, () => NONE);
  return (
    // A popover sits above open dialogs.
    <div role="status" aria-live="polite" ref={(node) => { if (node && list.length) { if (node.matches(":popover-open")) node.hidePopover(); node.showPopover(); } }}
      popover="manual" className="inset-x-0 top-auto bottom-5 m-0 mx-auto w-full max-w-md overflow-visible bg-white/0 px-4 [&:not(:popover-open)]:hidden">
      {list.map(({ id, text, bad }) => (
        <div key={id} className={cn("animate-in fade-in slide-in-from-bottom-2 mb-2 flex items-start gap-3 rounded-2xl border bg-white px-4 py-3 shadow-dialog", bad ? "border-danger/40" : "border-line")}>
          {bad ? <CircleAlert className="mt-px size-5 shrink-0 text-danger" /> : <CircleCheck className="mt-px size-5 shrink-0 text-success" />}
          <p className="flex-1 font-medium">{text}</p>
          <button type="button" onClick={() => close(id)} aria-label="Close message" className="-m-1 rounded-full p-1 text-grey hover:text-ink"><X className="size-4" /></button>
        </div>
      ))}
    </div>
  );
}
