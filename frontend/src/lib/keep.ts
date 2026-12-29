"use client";

import { useState } from "react";

/*
 * What someone chose on a page (tab, filter, search, page number) stays while they look at something
 * else, so Back returns to the same view. It is gone after a reload or log out.
 */
const kept = new Map<string, unknown>();
export const forgetKept = () => kept.clear();

export function useKept<T>(key: string, start: T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : start));
  return [value, (next) => { kept.set(key, next); setValue(next); }];
}
