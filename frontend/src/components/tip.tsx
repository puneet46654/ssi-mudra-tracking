"use client";

import { useState, type PointerEvent, type ReactNode } from "react";

const HALF = 130;

/**
 * Small dark label above the thing under the mouse. It only repeats what is also on the page or one
 * click away, so touch and keyboard miss nothing.
 */
export function useTip() {
  const [at, setAt] = useState<{ id: string; x: number; y: number } | null>(null);
  return {
    id: at?.id,
    over: (id: string) => ({
      onPointerEnter: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType === "touch") return;
        const box = event.currentTarget.getBoundingClientRect();
        setAt({ id, x: Math.min(Math.max(box.x + box.width / 2, HALF), innerWidth - HALF), y: box.y - 8 });
      },
      onPointerLeave: () => setAt(null),
    }),
    bubble: (content: ReactNode) => at && content && (
      <div aria-hidden className="pointer-events-none fixed z-30 max-w-[260px] -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-3 py-2 text-sm text-white/75 shadow-dialog [&_b]:block [&_b]:font-semibold [&_b]:whitespace-nowrap [&_b]:text-white" style={{ left: at.x, top: at.y }}>{content}</div>
    ),
  };
}
