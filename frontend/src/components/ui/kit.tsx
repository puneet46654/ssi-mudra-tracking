"use client";

import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, ChevronsUpDown, ChevronRight, LoaderCircle, Search, X, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from "react";
import { useBack } from "@/lib/back";
import { useKept } from "@/lib/keep";
import { cn } from "@/lib/utils";
import { sayError } from "./toast";

/* ---------- Buttons ---------- */

const looks = {
  primary: "bg-primary text-white shadow-accent hover:bg-primary-dark",
  outline: "border border-primary/30 bg-white text-primary shadow-card hover:border-primary/60 hover:bg-[#f3f5fb]",
  neutral: "border border-line bg-white text-ink shadow-card hover:border-primary/35 hover:text-primary",
  success: "bg-success text-white hover:brightness-110",
  danger: "bg-danger text-white hover:brightness-110",
  dangerOutline: "border-[1.5px] border-danger bg-white text-danger-ink hover:bg-danger-bg",
};
const sizes = { sm: "h-9 px-3.5 text-sm", md: "h-10.5 px-4.5", lg: "h-13 px-6 text-[16px]" };

type ButtonProps = Omit<ComponentProps<"button">, "onClick"> & {
  look?: keyof typeof looks;
  size?: keyof typeof sizes;
  icon?: LucideIcon;
  /** While a returned promise runs the button is busy; an error is shown as a message. */
  onClick?: () => unknown;
  busy?: boolean;
};

export function Button({ look = "neutral", size = "md", icon: Icon, className, children, onClick, busy, disabled, type = "button", ...rest }: ButtonProps) {
  const [running, setRunning] = useState(false);
  const working = busy || running;
  return (
    <button
      type={type}
      disabled={disabled || working}
      onClick={onClick && (async () => {
        const result = onClick();
        if (!(result instanceof Promise)) return;
        setRunning(true);
        try { await result; } catch (err) { sayError(err); } finally { setRunning(false); }
      })}
      className={cn("inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none", looks[look], sizes[size], className)}
      {...rest}
    >
      {working ? <LoaderCircle className="size-4.5 animate-spin" /> : Icon && <Icon className={size === "sm" ? "size-4" : "size-4.5"} />}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className, ...rest }: ComponentProps<"button"> & { icon: LucideIcon; label: string }) {
  return (
    <button type="button" aria-label={label} title={label} className={cn("grid size-9 shrink-0 place-items-center rounded-full text-ink2 transition hover:bg-tint hover:text-primary", className)} {...rest}>
      <Icon className="size-4.5" />
    </button>
  );
}

/* ---------- Surfaces ---------- */

export const Card = ({ className, ...rest }: ComponentProps<"section">) => (
  <section className={cn("glass min-w-0 overflow-clip rounded-card", className)} {...rest} />
);

export function CardHead({ title, note, children, className }: { title: ReactNode; note?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <header className={cn("flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 border-b border-line px-5 py-3 min-h-15", className)}>
      <div className="min-w-0">
        <h2 className="text-[17px] leading-6 font-semibold tracking-[-0.01em]">{title}</h2>
        {note && <p className="mt-0.5 text-sm text-grey">{note}</p>}
      </div>
      {children}
    </header>
  );
}

/** Back, title and actions of a page. Stays in reach while the page scrolls. */
export function PageHead({ title, note, children, home = "/dashboard" }: {
  title: string; note?: ReactNode; children?: ReactNode;
  /** Where Back goes when the page was opened directly; null on the first page. */
  home?: string | null;
}) {
  const back = useBack(home ?? "/dashboard");
  return (
    <header className="page-bar flex flex-wrap items-center gap-x-4 gap-y-3 py-4 max-sm:gap-x-2.5 lg:sticky lg:top-0 lg:z-10 lg:min-h-21">
      <title>{`${title} | SSI Mudra Tracking`}</title>
      {home !== null && <Button icon={ArrowLeft} onClick={back} className="pr-4.5 pl-3.5 max-sm:pr-3.5 max-sm:pl-2.5">Back</Button>}
      <div className="mr-auto max-sm:flex-1 sm:min-w-0">
        <h1 className={cn("text-2xl font-semibold tracking-[-0.025em] max-sm:text-xl", title.length < 20 && "whitespace-nowrap")}>{title}</h1>
        {note && <p className="text-sm text-ink2">{note}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5 max-sm:gap-2 max-sm:has-[[role=radiogroup]]:w-full max-sm:[&>button]:px-3.5">{children}</div>}
    </header>
  );
}

const tones = {
  blue: "bg-tint text-primary",
  green: "bg-success-bg text-success",
  amber: "bg-warning-bg text-warning",
  red: "bg-danger-bg text-danger-ink",
  grey: "bg-mist2 text-ink2",
};
export type Tone = keyof typeof tones;
export function Badge({ tone = "blue", dot = true, children }: { tone?: Tone; dot?: boolean; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-sm font-medium whitespace-nowrap", tones[tone])}>
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const Chip = ({ children }: { children: ReactNode }) => (
  <span className="grid h-7 min-w-7 place-items-center rounded-lg bg-tint px-1 text-sm font-semibold text-primary tabular-nums">{children}</span>
);
export const Avatar = ({ children, solid }: { children: ReactNode; solid?: boolean }) => (
  <span className={cn("grid size-9.5 shrink-0 place-items-center rounded-full text-sm font-semibold", solid ? "bg-primary text-white shadow-accent" : "bg-tint text-primary")}>{children}</span>
);
/** The code of an instrument. Its last 4 numbers are what people compare, so they stand out. */
export function Code({ children, className }: { children: string; className?: string }) {
  return <span className={cn("font-mono text-[14px] whitespace-nowrap", className ?? "text-primary")}><span className="opacity-75">{children.slice(0, -4)}</span><b className="font-bold">{children.slice(-4)}</b></span>;
}
export const Tile = ({ label, children, className }: { label: string; children: ReactNode; className?: string }) => (
  <div className={className}><p className="text-sm text-grey">{label}</p><p className="mt-0.5 font-medium">{children}</p></div>
);

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="grid justify-items-center px-6 py-10 text-center">
      <span className="grid size-15 place-items-center rounded-[20px] bg-white text-primary shadow-lift"><Icon className="size-6.5" strokeWidth={1.7} /></span>
      <p className="mt-4 text-[17px] font-semibold tracking-[-0.01em]">{title}</p>
      {children && <div className="mt-1 max-w-sm text-grey">{children}</div>}
    </div>
  );
}

export function Loading({ error }: { error?: Error }) {
  return error ? (
    <Card className="p-8 text-center"><p className="font-semibold">This page could not be loaded</p><p className="mt-1 text-grey">{error.message}</p></Card>
  ) : (
    <div role="status" className="grid animate-pulse gap-4">
      <span className="sr-only">Loading</span>
      <span className="h-25 rounded-card bg-mist2" /><span className="h-64 rounded-card bg-mist2" /><span className="h-40 rounded-card bg-mist2" />
    </div>
  );
}

/* ---------- Tables ---------- */

export type Column = string | { label: string; show?: ReactNode; sort?: () => void; order?: "ascending" | "descending"; className?: string };

/** On a phone every row becomes a block with the column names inside it (globals.css, .rows). */
export function Table({ head, children, className }: { head: Column[]; children: ReactNode; className?: string }) {
  const columns = head.map((cell) => (typeof cell === "string" ? { label: cell } : cell));
  const names = Object.fromEntries(columns.map(({ label }, i) => [`--c${i + 1}`, label ? `"${label}"` : "none"])) as CSSProperties;
  return (
    <div className="overflow-x-auto">
      <table style={names} className={cn("rows w-full text-left", className)}>
        <thead className="bg-subtle text-sm font-medium text-grey">
          <tr>{columns.map(({ label, show, sort, order, className: extra }, i) => {
            const Arrow = order === "ascending" ? ArrowUp : order === "descending" ? ArrowDown : ChevronsUpDown;
            return (
              <th key={i} scope="col" aria-sort={order} className={cn("border-b border-line px-3 py-2.5 font-medium whitespace-nowrap first:pl-5 last:pr-5", extra)}>
                {sort ? <button type="button" onClick={sort} className={cn("group/sort -mx-1.5 flex items-center gap-1 rounded-md px-1.5 py-0.5 transition hover:bg-mist2 hover:text-ink", order && "text-ink")}>{label}<Arrow aria-hidden className={cn("size-3.5", !order && "opacity-45 group-hover/sort:opacity-100")} /></button> : show ?? label}
              </th>
            );
          })}</tr>
        </thead>
        <tbody className="[&_td]:border-line [&_td]:px-3 [&_td]:py-3 [&_td:first-child]:pl-5 [&_td:last-child]:pr-5 [&_tr:not(:last-child)>td]:border-b">{children}</tbody>
      </table>
    </div>
  );
}

/** Sorting by a click on the column name. The choice is kept while moving between pages. */
export function useSort<T>(key: string, values: Record<string, (row: T) => string | number>, start: string) {
  const [sort, setSort] = useKept(`${key}-sort`, start);
  const down = sort.startsWith("-");
  const field = down ? sort.slice(1) : sort;
  return {
    sorted: (rows: T[]) => rows.map((row) => [values[field](row), row] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0) * (down ? -1 : 1)).map(([, row]) => row),
    /** Numbers start with the largest, words with A. */
    column: (label: string, name: string, first: "largest" | "smallest" = "smallest"): Column => ({
      label, order: field === name ? (down ? "descending" : "ascending") : undefined,
      sort: () => setSort(field === name ? (down ? name : `-${name}`) : first === "largest" ? `-${name}` : name),
    }),
  };
}

/** A row that opens something: click anywhere. Its first cell holds a real link or button for the keyboard. */
export function Row({ to, onOpen, className, children }: { to?: string; onOpen?: () => void; className?: string; children: ReactNode }) {
  const router = useRouter();
  return (
    <tr className={cn("group cursor-pointer transition-colors hover:bg-white/80", className)} onClick={(event) => {
      if ((event.target as HTMLElement).closest("a, button") || getSelection()?.toString()) return;
      if (to) router.push(to); else onOpen?.();
    }}>
      {children}
      <td className="open w-8"><ChevronRight aria-hidden className="ml-auto size-4.5 text-grey transition group-hover:translate-x-0.5 group-hover:text-primary" /></td>
    </tr>
  );
}

/** Search and dropdowns above a table, in one line. */
export function Filters({ children, active, onClear }: { children: ReactNode; active?: boolean; onClear?: () => void }) {
  return (
    <div className="filters flex flex-wrap items-center gap-2.5 border-b border-line px-5 py-3 max-sm:px-4">
      {children}
      {active && <button type="button" onClick={onClear} className="rounded-full px-2.5 py-1.5 text-sm font-medium text-primary hover:bg-tint">Clear</button>}
    </div>
  );
}

const PAGE = 15;
/** Splits long lists into pages. */
export function usePages<T>(rows: T[], key: string, size = PAGE) {
  const [page, setPage] = useKept(`${key}-page`, 1);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const first = (current - 1) * size;
  const footer = rows.length > size && (
    <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-2.5">
      <p className="text-sm text-grey">Showing {first + 1} to {Math.min(first + size, rows.length)} of {rows.length}</p>
      <div className="flex items-center gap-2">
        <Button size="sm" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</Button>
        <span className="text-sm text-grey tabular-nums">{current} of {pages}</span>
        <Button size="sm" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</Button>
      </div>
    </footer>
  );
  return { rows: rows.slice(first, first + size), footer };
}

/* ---------- Form fields ---------- */

const field = "h-11 w-full rounded-field border border-line bg-white px-3.5 text-ink outline-none transition placeholder:text-grey hover:border-primary/35 focus:border-primary focus:ring-4 focus:ring-primary/12 disabled:bg-subtle disabled:text-grey";

export function Field({ label, note, children, className }: { label: string; note?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <label className={cn("block min-w-0", className)}>
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {note && <span className="mt-1.5 block text-sm text-grey">{note}</span>}
    </label>
  );
}
export const Input = ({ className, ...rest }: ComponentProps<"input">) => <input autoComplete="off" className={cn(field, className)} {...rest} />;
export const TextArea = ({ className, ...rest }: ComponentProps<"textarea">) => <textarea className={cn(field, "h-24 resize-none py-3", className)} {...rest} />;
export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <span className={cn("relative block", className)}>
      <select className={cn(field, "appearance-none truncate pr-10")} {...rest}>{children}</select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-ink2" />
    </span>
  );
}
export function SearchBox({ className, ...rest }: ComponentProps<"input">) {
  return (
    <span className={cn("relative block", className)}>
      <Input type="search" className="pr-9.5 [&::-webkit-search-cancel-button]:hidden" {...rest} />
      <Search className="pointer-events-none absolute top-1/2 right-3.5 size-4.5 -translate-y-1/2 text-ink2" />
    </span>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label, size = "md" }: {
  value: T; options: { value: T; label: ReactNode }[]; onChange: (value: T) => void; label: string; size?: "md" | "lg";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex max-w-full overflow-x-auto rounded-full bg-mist2 p-1 [scrollbar-width:none]">
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={option.value === value} onClick={() => onChange(option.value)}
          className={cn("flex items-center gap-2.5 rounded-full px-4 font-medium whitespace-nowrap transition", size === "lg" ? "h-11 px-5" : "h-9 px-4 text-sm", option.value === value ? "bg-white text-primary shadow-card" : "text-ink2 hover:text-ink")}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** A choice of one from a few, as large buttons. */
export function Choices({ value, options, onChange, label, className }: { value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; label: string; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("grid grid-cols-2 gap-2.5 sm:grid-cols-3", className)}>
      {options.map((option) => (
        <button key={option.value} type="button" role="radio" aria-checked={option.value === value} onClick={() => onChange(option.value)}
          className={cn("min-h-13 rounded-field border px-3 py-2 font-medium transition", option.value === value ? "border-primary bg-tint text-primary ring-1 ring-primary" : "border-line bg-white shadow-card hover:border-primary/35")}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Dialog ---------- */

/** Modal window. Closes with Escape, the X, or a click outside. Render it only while it is open. */
export function Dialog({ title, note, onClose, children, wide, side, tools }: {
  title: ReactNode; note?: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean;
  /** At the right edge, so the page beside it stays readable. */
  side?: boolean; tools?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const node = ref.current; node?.showModal(); return () => node?.close(); }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className={cn("sheet overflow-y-auto bg-white text-ink shadow-dialog", side ? "side my-0 mr-0 ml-auto h-dvh max-h-dvh w-full max-w-[470px] sm:rounded-l-[28px]" : "m-auto max-h-[calc(100dvh-32px)] w-[calc(100%-32px)] rounded-[28px]", !side && (wide ? "max-w-2xl" : "max-w-[540px]"))}>
      <div className="p-6 sm:p-7">
        <header className="mb-4 flex items-start justify-between gap-4">
          <div><h2 id={id} className="text-xl font-semibold tracking-[-0.02em]">{title}</h2>{note && <p className="mt-1 text-grey">{note}</p>}</div>
          <div className="-mt-0.5 -mr-1.5 flex shrink-0 gap-0.5">{tools}<IconButton icon={X} label="Close" onClick={onClose} /></div>
        </header>
        {children}
      </div>
    </dialog>
  );
}
export const DialogActions = ({ children }: { children: ReactNode }) => <div className="mt-6 grid gap-3 sm:grid-cols-2">{children}</div>;

/** Form that shows an error under the fields and keeps its button busy while saving. */
export function useSubmit(action: () => Promise<unknown>) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const onSubmit = async (event: { preventDefault: () => void }) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try { await action(); } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong. Please try again."); } finally { setBusy(false); }
  };
  return { onSubmit, busy, error, setError };
}
export const FormError = ({ children }: { children: string }) =>
  children ? <p role="alert" className="mt-4 rounded-field bg-danger-bg px-3.5 py-2.5 text-sm font-medium text-danger-ink">{children}</p> : null;
