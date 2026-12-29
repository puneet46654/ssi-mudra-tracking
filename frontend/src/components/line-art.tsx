import { cn } from "@/lib/utils";

const RADIUS = 26;
const ROW = RADIUS * 2;
const LEFT = 34;
const RIGHT = 382;
/** In from the left edge, four rows, out again at the left edge. */
const LINE = `M-60 20 H${RIGHT} a${RADIUS} ${RADIUS} 0 0 1 0 ${ROW} H${LEFT} a${RADIUS} ${RADIUS} 0 0 0 0 ${ROW} H${RIGHT} a${RADIUS} ${RADIUS} 0 0 1 0 ${ROW} H-60`;
const station = (n: number) => {
  const row = Math.floor(n / 4), place = n % 4;
  return { x: 62 + 98 * (row % 2 ? 3 - place : place), y: 20 + row * ROW };
};
/** Where the marks come to rest, in percent of the line: always halfway between two stations. */
const MARKS = [[96, "done"], [79.9, "work"], [61.8, "work"], [43.5, "wait"], [32.8, "work"], [9.4, "work"]] as const;
const LOOKS = { done: "fill-done", work: "fill-work", wait: "fill-white stroke-wait stroke-[3.5]" };

/** The 16 stations as a drawing. The marks roll to their places once, when the page opens. */
export function LineArt({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 416 196" className={cn("overflow-visible", className)}>
      <path d={LINE} fill="none" stroke="#fff" strokeWidth="9" />
      <path d={LINE} fill="none" className="stroke-primary/12" strokeWidth="2" />
      {MARKS.map(([rest, look], i) => (
        <circle key={rest} r={look === "wait" ? 6.25 : 8} className={cn("roll", LOOKS[look])} style={{ offsetPath: `path("${LINE}")`, offsetDistance: `${rest}%`, animationDelay: `${0.15 + i * 0.16}s` }} />
      ))}
      {Array.from({ length: 16 }, (_, n) => {
        const { x, y } = station(n);
        return (
          <g key={n}>
            <circle cx={x} cy={y} r="13" className="fill-white stroke-primary/20" strokeWidth="1.5" />
            <text x={x} y={y + 4} textAnchor="middle" className="fill-primary text-[11.5px] font-semibold">{n + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}
