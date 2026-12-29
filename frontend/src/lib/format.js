"use client";

import { useSyncExternalStore } from "react";
import { dayOf } from "@backend/lib/dates";
import { breakAt, DEFAULTS, elapsed } from "@backend/lib/settings";
import { useApi } from "./api";

const ZONE = "Asia/Kolkata";
const time = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
const shortDay = new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, day: "2-digit", month: "short" });
const longDay = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "2-digit", month: "short", year: "numeric" });

export const clockTime = (at) => time.format(new Date(at));
/** "28 Dec, 11:26" */
export const dayTime = (at) => `${shortDay.format(new Date(at))}, ${clockTime(at)}`;
/** Time alone when it was today, otherwise with the day. */
export const smartTime = (at, now) => (dayOf(at) === dayOf(now) ? clockTime(at) : dayTime(at));
/** "09 Jan 2027" from "2027-01-09" */
export const fullDay = (day) => longDay.format(new Date(`${day}T00:00:00Z`));
/** "15 to 28 Dec 2026" */
export function dayRange(from, to) {
  if (from === to) return fullDay(from);
  const [a, b] = [fullDay(from), fullDay(to)];
  return `${a.slice(3) === b.slice(3) ? a.slice(0, 2) : a.slice(7) === b.slice(7) ? a.slice(0, 6) : a} to ${b}`;
}
/** "27-10-2026" from "2026-10-27" */
export const plainDay = (day) => day.split("-").reverse().join("-");

/** "2 h 05 min" */
export function duration(ms) {
  if (ms === undefined) return "-";
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return days ? `${days} d ${hours} h` : `${hours} h ${String(minutes % 60).padStart(2, "0")} min`;
}

export const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join("");

/* The present time, moving every 15 seconds, so "Open 28 min" stays right. */
let now = 0;
const subscribers = new Set();
let timer;
export function useNow() {
  return useSyncExternalStore(
    (notify) => {
      subscribers.add(notify);
      timer ??= setInterval(() => { now = Date.now(); subscribers.forEach((n) => n()); }, 15_000);
      return () => {
        subscribers.delete(notify);
        if (!subscribers.size) { clearInterval(timer); timer = undefined; }
      };
    },
    () => (timer && now ? now : (now = Math.floor(Date.now() / 1000) * 1000)),
    () => 0,
  );
}
/** The settings of the administrator; they come with the session. */
export const useSettings = () => useApi("/api/session").data?.settings ?? DEFAULTS;
/** How long something has lasted, counting only the work hours, without the breaks. */
export function useSince() {
  const settings = useSettings();
  return (at, moment) => duration(elapsed(at, moment, settings));
}
/** "Break until 13:20" while a break is on. */
export function useBreak() {
  const now = useNow();
  const { breaks } = useSettings();
  const on = now ? breakAt(now, breaks) : undefined;
  return on && `Break until ${on.end}`;
}
/** "in 12 days", "today", "3 days late" */
export function dueIn(day, now) {
  const days = Math.round((Date.parse(day) - Date.parse(dayOf(now))) / 86_400_000);
  return { late: days < 0, text: days === 0 ? "today" : days > 0 ? `in ${count(days, "day")}` : `${count(-days, "day")} late` };
}
