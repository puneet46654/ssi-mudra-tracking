import type { Instrument } from "@/lib/types";
import { cn } from "@/lib/utils";

export type Look = "progress" | "waiting" | "late" | "held";
export const LOOK_ORDER: Look[] = ["progress", "waiting", "late", "held"];
export const lookOf = (i: Instrument & { tooLong?: boolean }): Look => (i.state === "held" ? "held" : i.state === "progress" ? "progress" : i.tooLong ? "late" : "waiting");

const looks: Record<Look, string> = {
  progress: "rounded-full bg-work",
  waiting: "rounded-full border-[3px] border-wait bg-white",
  late: "rounded-full bg-wait ring-2 ring-wait/40",
  held: "rotate-45 scale-90 rounded-[3px] bg-held",
};

/** The soft tile behind a large mark. */
export const LOOK_TILE: Record<Look, string> = { progress: "bg-work/10", waiting: "bg-wait/12", late: "bg-wait/20", held: "bg-held/10" };

/** One instrument, or the key of a state. Every state has its own shape, so it never depends on colour alone. */
export const Mark = ({ look, className }: { look: Look; className?: string }) => <i aria-hidden className={cn("block size-3 shrink-0", looks[look], className)} />;
