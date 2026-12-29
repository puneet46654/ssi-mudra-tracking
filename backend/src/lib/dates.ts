/** Days are factory days in India (IST, UTC+5:30, no daylight saving). Times are stored in UTC. */
const IST = 5.5 * 3_600_000;
export const DAY = 86_400_000;

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
  && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().startsWith(value);

/** IST calendar day (YYYY-MM-DD) of a moment. */
export const dayOf = (at: number | string): string => new Date(new Date(at).getTime() + IST).toISOString().slice(0, 10);

/** First and last moment of a range of IST days, as sortable UTC strings. */
export const startOf = (day: string): string => new Date(new Date(`${day}T00:00:00Z`).getTime() - IST).toISOString();
export const endOf = (day: string): string => new Date(new Date(`${day}T00:00:00Z`).getTime() - IST + DAY - 1).toISOString();

export const addDays = (day: string, count: number): string =>
  new Date(new Date(`${day}T00:00:00Z`).getTime() + count * DAY).toISOString().slice(0, 10);

/** Every day from `from` to `to`, both included. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day);
  return days;
}
