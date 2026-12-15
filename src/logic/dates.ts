import type { Day } from "../types";

const DAY_MS = 86_400_000;

export function isDay(value: unknown): value is Day {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Today in the user's time zone, not UTC: at 00:30 in Bratislava it's already tomorrow. */
export function today(now: Date = new Date()): Day {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function utc(day: Day): number {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Whole days from a to b; negative when b is earlier. Daylight saving can't shift it. */
export function daysBetween(a: Day, b: Day): number {
  return Math.round((utc(b) - utc(a)) / DAY_MS);
}

export function addDays(day: Day, n: number): Day {
  return new Date(utc(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Monday of the week the day falls in. */
export function weekStart(day: Day): Day {
  const weekday = (new Date(utc(day)).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(day, -weekday);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "12 Dec", with the year only when it isn't this year. */
export function formatDay(day: Day, now: Day): string {
  const [y, m, d] = day.split("-").map(Number);
  const base = `${d} ${MONTHS[m - 1]}`;
  return y === Number(now.slice(0, 4)) ? base : `${base} ${y}`;
}

/** "today", "tomorrow", "Thu 18 Dec", "yesterday", "3 days ago". */
export function relativeDay(day: Day, now: Day): string {
  const diff = daysBetween(now, day);
  if (diff === 0) return "today";
  if (diff === 1) return "tomorrow";
  if (diff === -1) return "yesterday";
  if (diff < 0) return `${-diff} days ago`;
  if (diff < 7) {
    const weekday = (new Date(utc(day)).getUTCDay() + 6) % 7;
    return `${WEEKDAYS[weekday]} ${formatDay(day, now)}`;
  }
  return formatDay(day, now);
}

/** "9 days", "3 weeks": how long someone has been waiting. */
export function duration(days: number): string {
  if (days < 14) return days === 1 ? "1 day" : `${days} days`;
  const weeks = Math.floor(days / 7);
  return `${weeks} weeks`;
}
