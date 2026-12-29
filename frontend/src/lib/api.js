"use client";

import { useEffect, useSyncExternalStore } from "react";

/** True when the data lives in this browser instead of on the server (local use). */
export const LOCAL = process.env.NEXT_PUBLIC_DATA_MODE === "browser";

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(method, path, body) {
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

async function answer(method, path, body) {
  let result;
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
  return result.data;
}

/* ---------- Shared cache: pages show the last known data at once and refresh behind it ---------- */

const EMPTY = {};
const entries = new Map();
const watchers = new Map();
const running = new Map();
let generation = 0;

function put(path, entry) {
  entries.set(path, entry);
  watchers.get(path)?.forEach((notify) => notify());
}

function load(path) {
  const already = running.get(path);
  if (already) return already;
  const started = generation;
  const run = answer("GET", path)
    .then(
      (data) => { if (started === generation) put(path, { data }); },
      (error) => { if (started === generation) put(path, { data: error.status === 0 ? entries.get(path)?.data : undefined, error }); },
    )
    .finally(() => { if (running.get(path) === run) running.delete(path); });
  running.set(path, run);
  return run;
}

/** Reloads everything on screen; data of other pages is dropped. */
export function refresh() {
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
export function useApi(path) {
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
  return entry;
}

/** Sends a change, then refreshes what is on screen. */
export async function send(method, path, body = {}) {
  const data = await answer(method, path, body);
  await refresh();
  return data;
}

export const fetchOnce = (path) => answer("GET", path);

const POLL_MS = 5_000;
const FULL_REFRESH_MS = 60_000;

/** Watches for changes made by other people and reloads the screen when there are any. */
export function useLiveUpdates(active) {
  useEffect(() => {
    if (!active) return;
    let known = null;
    let last = Date.now();
    const check = async () => {
      if (document.hidden) return;
      try {
        const { revision } = await answer("GET", "/api/realtime");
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
