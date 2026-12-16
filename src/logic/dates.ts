import type { Messages } from "../i18n/en";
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
  return addDays(day, -weekdayOf(day));
}

/** Monday = 0. */
export function weekdayOf(day: Day): number {
  return (new Date(utc(day)).getUTCDay() + 6) % 7;
}

/** "13.12.2026", in every language. */
export function formatDay(day: Day): string {
  const [y, m, d] = day.split("-");
  return `${d}.${m}.${y}`;
}

/**
 * Reads a date the way people type it: "24.12.2026", "1. 2. 2026", "24/12/2026", "24122026" or
 * "24.12.26". The day always comes first. Also takes the stored form. Null when there's no such day.
 */
export function parseDay(input: string): Day | null {
  const text = input.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const dmy = /^(\d{1,2})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{4}|\d{2})$/.exec(text) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(text);
  const [y, m, d] = iso ? iso.slice(1) : dmy ? [dmy[3], dmy[2], dmy[1]] : [];
  if (!y) return null;
  const year = y.length === 2 ? `20${y}` : y;
  // a year outside this range is a typo, like 0206 for 2026
  if (Number(year) < 1970 || Number(year) > 2100) return null;
  const day = `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return isDay(day) ? day : null;
}

/** "9:30", "9.30", "930" or "9" become "09:30" and "09:00". 24-hour only; null when it isn't a time. */
export function parseTime(input: string): string | null {
  const match = /^(\d{1,2})(?:[:.]?(\d{2}))?$/.exec(input.trim());
  if (!match) return null;
  const [hours, minutes] = [Number(match[1]), Number(match[2] ?? 0)];
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** "14:05" on the user's clock. */
export function clockTime(now: Date = new Date()): string {
  return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
}

/** "today", "tomorrow", "Thu 18.12.2026", "yesterday", "3 days ago". */
export function relativeDay(day: Day, now: Day, t: Messages): string {
  const diff = daysBetween(now, day);
  if (diff === 0) return t.date.today;
  if (diff === 1) return t.date.tomorrow;
  if (diff < 0) return t.date.ago(-diff);
  return diff < 7 ? `${t.date.weekdays[weekdayOf(day)]} ${formatDay(day)}` : formatDay(day);
}
