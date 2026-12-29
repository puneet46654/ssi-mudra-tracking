import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { LOOK_TILE, Mark, type Look } from "./marks";

export type Figure = {
  label: string; value: ReactNode; note?: ReactNode; href?: string; tone?: "red" | "amber";
  /** The picture at the right: an icon, or the mark of a state, which makes the number the key to that mark. */
  icon?: LucideIcon; mark?: Look;
};

/** The key numbers of a page, large enough to read from a step away. */
export function Figures({ items }: { items: Figure[] }) {
  return (
    <dl className={cn("mb-4 grid grid-cols-2 gap-4 max-sm:gap-2.5", items.length === 3 ? "md:grid-cols-3" : items.length === 5 ? "md:grid-cols-6 lg:grid-cols-5 md:max-lg:[&>*]:col-span-2 md:max-lg:[&>:nth-child(n+4)]:col-span-3" : "lg:grid-cols-4")}>
      {items.map(({ label, value, note, href, tone, icon: Icon, mark }) => (
        <div key={label} className={cn("glass relative flex justify-between gap-2 rounded-card py-4 pr-4 pl-5 max-sm:py-3 max-sm:pl-4", href && "transition hover:-translate-y-0.5 hover:bg-white", items.length === 3 && "max-md:last:col-span-2", items.length === 5 && "max-md:first:col-span-2")}>
          <div className="flex min-w-0 flex-col">
            <dt className="text-sm text-grey">{href ? <Link href={href} className="after:absolute after:inset-0 after:rounded-card">{label}</Link> : label}</dt>
            {/* At the bottom, so that all numbers stand in one line when a name needs two. */}
            <dd className="mt-auto pt-1">
              <span className={cn("block text-[clamp(26px,2.150vw,34px)] leading-[1.18] font-semibold tracking-[-0.03em] whitespace-nowrap", tone === "red" && "text-danger", tone === "amber" && "text-warning")}>{value}</span>
              {note && <span className="mt-0.5 block text-sm text-grey">{note}</span>}
            </dd>
          </div>
          {(Icon || mark) && (
            <span aria-hidden className={cn("grid size-11 shrink-0 place-items-center rounded-[14px] max-sm:size-9 max-sm:rounded-xl", mark ? LOOK_TILE[mark] : "bg-tint text-primary")}>
              {mark ? <Mark look={mark} className="size-4.5 max-sm:size-4" /> : Icon && <Icon className="size-5.5" strokeWidth={1.8} />}
            </span>
          )}
        </div>
      ))}
    </dl>
  );
}

/** "3 of 20" with a bar. */
export function Progress({ value, total, tone = "bg-work" }: { value: number; total: number; tone?: string }) {
  return (
    <span className="flex items-center gap-3 whitespace-nowrap tabular-nums">
      <span className="h-2 w-28 overflow-hidden rounded-full bg-mist2 max-sm:w-20"><i className={cn("block h-full rounded-full", tone)} style={{ width: `${total ? (value / total) * 100 : 0}%` }} /></span>
      <span className="text-ink2">{value} of {total}</span>
    </span>
  );
}
