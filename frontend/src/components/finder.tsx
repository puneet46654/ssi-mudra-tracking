"use client";

import { ArrowRight, ClipboardList, ScanLine, Search, TrendingUp, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { readCode } from "@backend/lib/code";
import { useApi } from "@/lib/api";
import { useIsAdmin } from "@/lib/me";
import type { Instrument, Order, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { nowAt, StatusBadge } from "./status";
import { Code } from "./ui/kit";

export type FinderPage = { href: string; label: string; icon: LucideIcon };
type Hit = { key: string; group: string; href: string; icon: LucideIcon; text: React.ReactNode; note?: string; end?: React.ReactNode };

const PAUSE = 180;

/** One box to reach any instrument, order, employee or page. Opens with Ctrl K or the / key. */
export function Finder({ pages, onClose }: { pages: FinderPage[]; onClose: () => void }) {
  const router = useRouter();
  const admin = useIsAdmin();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const [pressed, setPressed] = useState(false);
  useEffect(() => { const node = dialog.current; node?.showModal(); return () => node?.close(); }, []);
  useEffect(() => { const timer = setTimeout(() => setQuery(text.trim()), PAUSE); return () => clearTimeout(timer); }, [text]);

  const wanted = text.trim().toLowerCase();
  const long = query.replace(/[^a-z0-9]/gi, "").length >= 2;
  const found = useApi<{ instruments: Instrument[]; more: number }>(long ? `/api/instruments?q=${encodeURIComponent(query)}` : null).data;
  const orders = useApi<{ orders: Order[] }>("/api/orders").data?.orders ?? [];
  const people = useApi<{ employees: Profile[] }>(admin ? "/api/employees" : null).data?.employees ?? [];
  const searching = wanted.length > 1 && (query.toLowerCase() !== wanted || (long && !found));

  const digits = wanted.replace(/^order\s*/, "");
  const hits: Hit[] = !wanted ? pages.map((p) => ({ key: p.href, group: "Go to", href: p.href, icon: p.icon, text: p.label })) : [
    ...(/^\d+$/.test(digits) ? orders.filter((o) => String(o.no).includes(digits)).slice(0, 3) : []).map((o): Hit => ({ key: `o${o.no}`, group: "Orders", href: `/orders/${o.no}`, icon: ClipboardList, text: `Order ${o.no}`, note: `${o.completed} of ${o.quantity} in store` })),
    ...(long ? found?.instruments ?? [] : []).slice(0, 6).map((i): Hit => ({ key: i.code, group: "Instruments", href: `/trace?code=${i.code}`, icon: ScanLine, text: <Code className="text-ink">{i.display}</Code>, note: `${i.name}, ${nowAt(i)}`, end: <StatusBadge status={i.state} /> })),
    ...people.filter((p) => p.role === "employee" && `${p.name} ${p.username}`.toLowerCase().includes(wanted)).slice(0, 4).map((p): Hit => ({ key: `p${p.username}`, group: "Employees", href: `/performance/${encodeURIComponent(p.username)}`, icon: TrendingUp, text: p.name, note: `Completed work, ${p.department}` })),
    ...pages.filter((p) => p.label.toLowerCase().includes(wanted)).map((p): Hit => ({ key: p.href, group: "Pages", href: p.href, icon: p.icon, text: p.label })),
  ];
  const total = (found?.instruments.length ?? 0) + (found?.more ?? 0);
  if (wanted && long && total > 6) hits.push({ key: "all", group: "Instruments", href: `/trace?q=${encodeURIComponent(query)}`, icon: Search, text: `Show all ${total} instruments` });
  const current = Math.min(at, hits.length - 1);
  const go = (href: string) => { onClose(); router.push(href); };
  const best = hits[current]?.href ?? `/trace?q=${encodeURIComponent(text.trim())}`;
  // Enter may come before the answer: then the first result opens as soon as it is there.
  const early = useEffectEvent(() => go(best));
  useEffect(() => { if (pressed && !searching) early(); }, [pressed, searching]);

  return (
    <dialog ref={dialog} aria-label="Find" onCancel={(event) => { event.preventDefault(); onClose(); }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="sheet mx-auto mt-[9vh] mb-auto w-[calc(100%-24px)] max-w-[620px] overflow-hidden rounded-[20px] bg-white text-ink shadow-dialog">
      <form role="search" onSubmit={(event) => {
        event.preventDefault();
        // A scanner is faster than the list, so a whole code opens at once.
        const code = readCode(text);
        if (typeof code !== "string") go(`/trace?code=${code.key}`);
        else if (searching) setPressed(true);
        else if (hits[current] || wanted) go(best);
      }}>
        <label className="flex items-center gap-3.5 border-b border-line px-5">
          <Search aria-hidden className="size-5 shrink-0 text-grey" />
          <span className="sr-only">Find an instrument, order or page</span>
          <input autoFocus role="combobox" aria-expanded aria-controls="finder-list" aria-activedescendant={hits[current] ? `find-${current}` : undefined} autoComplete="off" spellCheck={false}
            placeholder={admin ? "Code, order, employee or page" : "Code, order or page"} value={text} onChange={(event) => { setText(event.target.value); setAt(0); setPressed(false); }}
            onKeyDown={(event) => {
              const move = { ArrowDown: 1, ArrowUp: -1 }[event.key];
              if (!move || !hits.length) return;
              event.preventDefault();
              const next = (current + move + hits.length) % hits.length;
              setAt(next);
              document.getElementById(`find-${next}`)?.scrollIntoView({ block: "nearest" });
            }}
            className="h-15 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-grey" />
          <kbd className="rounded-md border border-line px-1.5 text-xs leading-5 text-grey max-sm:hidden">Esc</kbd>
        </label>
        <ul id="finder-list" role="listbox" aria-label="Results" className={cn("max-h-[min(440px,60dvh)] overflow-y-auto p-2 transition-opacity", searching && "opacity-60")}>
          {hits.map((hit, n) => (
            <li key={hit.key} role="presentation">
              {hit.group !== hits[n - 1]?.group && hit.key !== "all" && <p className="px-3 pt-2.5 pb-1 text-xs font-medium text-grey">{hit.group}</p>}
              <button type="button" role="option" id={`find-${n}`} aria-selected={n === current} tabIndex={-1} onPointerMove={() => n !== current && setAt(n)} onClick={() => go(hit.href)}
                className={cn("flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-1.5 text-left", n === current && "bg-tint")}>
                <hit.icon aria-hidden className={cn("size-4.5 shrink-0", n === current ? "text-primary" : "text-grey")} strokeWidth={1.8} />
                <span className="min-w-0 flex-1"><span className="font-medium">{hit.text}</span>{hit.note && <span className="block truncate text-sm text-grey">{hit.note}</span>}</span>
                {hit.end}
                <ArrowRight aria-hidden className={cn("size-4 text-primary max-sm:hidden", n !== current && "invisible")} />
              </button>
            </li>
          ))}
          {!hits.length && <li className="px-4 py-9 text-center text-grey">{searching ? "Searching" : "Nothing found. Try the last 4 numbers of the code."}</li>}
        </ul>
      </form>
    </dialog>
  );
}

export const typing = (node: Element | null) => !!node?.closest("input, textarea, select, [contenteditable]");
const SCAN_GAP = 60;

/**
 * Keys that work on every office page while no field is in use: Ctrl K or / opens the finder, and the
 * RFID reader opens the instrument that was scanned. A reader types like a keyboard, only much faster.
 */
export function useOfficeKeys(onFind: () => void) {
  const router = useRouter();
  const find = useEffectEvent(onFind);
  useEffect(() => {
    let scan = "";
    let last = 0;
    const press = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!document.querySelector("dialog[open]")) find();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || typing(document.activeElement) || document.querySelector("dialog[open]")) return;
      if (event.key === "/") { event.preventDefault(); find(); return; }
      const quick = event.timeStamp - last < SCAN_GAP;
      last = event.timeStamp;
      if (event.key === "Enter") {
        const code = quick ? readCode(scan) : "";
        scan = "";
        // Enter must not press the button that happens to be in focus.
        if (typeof code !== "string") { event.preventDefault(); router.push(`/trace?code=${code.key}`); }
      } else if (event.key.length === 1) scan = quick ? scan + event.key : event.key;
    };
    addEventListener("keydown", press, true);
    return () => removeEventListener("keydown", press, true);
  }, [router]);
}
