import { cn } from "@/lib/utils";

/** The back of the instrument with the code as it is typed, to compare with the real one. */
export function InstrumentBack({ short, date, number, className }: { short: string; date: string; number: string; className?: string }) {
  const lines = [short.padEnd(3, "·"), `M${date.padEnd(8, "·")}`, number.padEnd(4, "·")];
  return (
    <svg viewBox="0 0 334 230" role="img" aria-label={`Code on the instrument: ${lines.join(" ")}`} className={cn("w-full max-w-[210px]", className)}>
      <rect x="4" y="101" width="44" height="23" rx="3" fill="#8f9ab0" />
      <rect x="4" y="104" width="44" height="6" fill="#b4bccb" />
      <path d="M41 84 94 13a24 24 0 0 1 19-9.500h182a34 34 0 0 1 34 34v155a34 34 0 0 1-34 34H113a24 24 0 0 1-19-9.500L41 146a50 50 0 0 1 0-62Z" fill="#1a2336" stroke="#0c1220" strokeWidth="2" />
      {[[121, 31], [259, 31], [121, 199], [259, 199]].map(([x, y]) => (
        <g key={`${x}-${y}`}><circle cx={x} cy={y} r="12" fill="#aab3c5" /><circle cx={x} cy={y} r="5.500" fill="#667085" /></g>
      ))}
      <rect x="300" y="93" width="14" height="44" rx="6" fill="#dfe4ec" />
      <rect x="92" y="56" width="194" height="118" rx="12" fill="#232e47" stroke="#33405e" strokeWidth="1.500" />
      <g fill="#fff" fontFamily="var(--font-mono)" fontSize="21" textAnchor="middle" letterSpacing=".5">
        {lines.map((line, i) => (
          <text key={i} x="189" y={92 + i * 31}>
            {[...line].map((char, n) => <tspan key={n} fillOpacity={char === "·" ? 0.35 : 1}>{char}</tspan>)}
          </text>
        ))}
      </g>
    </svg>
  );
}
