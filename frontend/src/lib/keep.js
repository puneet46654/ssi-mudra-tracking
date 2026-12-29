"use client";

import { useState } from "react";

/*
 * What someone chose on a page (tab, filter, search, page number) stays while they look at something
 * else, so Back returns to the same view. It is gone after a reload or log out.
 */
const kept = new Map();
export const forgetKept = () => kept.clear();

export function useKept(key, start) {
  const [value, setValue] = useState(() => (kept.has(key) ? kept.get(key) : start));
  return [value, (next) => { kept.set(key, next); setValue(next); }];
}
