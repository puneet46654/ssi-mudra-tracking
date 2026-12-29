"use client";

import { useEffect, useSyncExternalStore } from "react";

/** True when the data lives in this browser instead of on the server (local use). */
export const LOCAL = process.env.NEXT_PUBLIC_DATA_MODE === "browser";

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";
type Answer = { status: number; data: Record<string, unknown> };

async function request(method: Method, path: string, body?: unknown): Promise<Answer> {
  if (process.env.NEXT_PUBLIC_DATA_MODE === "browser") {
    return (await import("./local-backend")).localRequest(method, path, body);
  }
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}

async function answer<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let result: Answer;
  try {
    result = await request(method, path, body);
  } catch (err) {
    console.error(err);
    throw new ApiError(0, LOCAL ? "The browser storage could not be used." : "No connection. Check the network and try again.");
  }
  if (result.status >= 400) {
    const { message } = result.data;
    throw new ApiError(result.status, typeof message === "string" ? message : "Something went wrong. Please try again.");
  }
  return result.data as T;
}

/* ---------- Shared cache: pages show the last known data at once and refresh behind it ---------- */

type Entry = { data?: unknown; error?: ApiError };
const EMPTY: Entry = {};
const entries = new Map<string, Entry>();
const watchers = new Map<string, Set<() => void>>();
const running = new Map<string, Promise<void>>();
let generation = 0;

function put(path: string, entry: Entry) {
  entries.set(path, entry);
  watchers.get(path)?.forEach((notify) => notify());
}

function load(path: string): Promise<void> {
  const already = running.get(path);
  if (already) return already;
  const started = generation;
  const run = answer<unknown>("GET", path)
    .then(
      (data) => { if (started === generation) put(path, { data }); },
      (error: ApiError) => { if (started === generation) put(path, { data: error.status === 0 ? entries.get(path)?.data : undefined, error }); },
    )
    .finally(() => { if (running.get(path) === run) running.delete(path); });
  running.set(path, run);
  return run;
}

/** Reloads everything on screen; data of other pages is dropped. */
export function refresh(): Promise<unknown> {
  generation++;
  running.clear();
  for (const path of [...entries.keys()]) if (!watchers.get(path)?.size) entries.delete(path);
  return Promise.all([...watchers].filter(([, set]) => set.size).map(([path]) => load(path)));
}

/** Forgets everything, for example after logging in or out. */
export function forget() {
  generation++;
  running.clear();
  entries.clear();
}

/** Data of a GET endpoint, kept up to date. Pass null to load nothing. */
export function useApi<T>(path: string | null): { data?: T; error?: ApiError } {
  const entry = useSyncExternalStore(
    (notify) => {
      if (!path) return () => {};
      const set = watchers.get(path) ?? new Set();
      watchers.set(path, set.add(notify));
      return () => { set.delete(notify); };
    },
    () => (path ? entries.get(path) : undefined) ?? EMPTY,
    () => EMPTY,
  );
  useEffect(() => { if (path) void load(path); }, [path]);
  return entry as { data?: T; error?: ApiError };
}

/** Sends a change, then refreshes what is on screen. */
export async function send<T = unknown>(method: Exclude<Method, "GET">, path: string, body: unknown = {}): Promise<T> {
  const data = await answer<T>(method, path, body);
  await refresh();
  return data;
}

export const fetchOnce = <T,>(path: string) => answer<T>("GET", path);

const POLL_MS = 5_000;
const FULL_REFRESH_MS = 60_000;

/** Watches for changes made by other people and reloads the screen when there are any. */
export function useLiveUpdates(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let known: number | null = null;
    let last = Date.now();
    const check = async () => {
      if (document.hidden) return;
      try {
        const { revision } = await answer<{ revision: number }>("GET", "/api/realtime");
        const changed = known !== null && revision !== known;
        known = revision;
        if (changed || Date.now() - last > FULL_REFRESH_MS) {
          last = Date.now();
          await refresh();
        }
      } catch { /* offline for a moment: try again at the next tick */ }
    };
    // At once, so a change right after the page opened is noticed; and again when the page comes back into view.
    void check();
    const timer = setInterval(check, POLL_MS);
    document.addEventListener("visibilitychange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); };
  }, [active]);
}
