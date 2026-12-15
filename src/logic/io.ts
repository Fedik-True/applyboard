import {
  CLOSED_REASONS,
  STAGES,
  type Application,
  type ClosedReason,
  type Day,
  type HistoryEntry,
  type NextStep,
  type Stage,
} from "../types";
import { isDay } from "./dates";

export const FORMAT = "applyboard";
export const VERSION = 1;

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function toJson(apps: Application[], now: Date = new Date()): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), applications: apps }, null, 2);
}

const COLUMNS: [string, (a: Application) => string][] = [
  ["Company", (a) => a.company],
  ["Role", (a) => a.role],
  ["Stage", (a) => a.stage],
  ["Closed because", (a) => a.closedReason ?? ""],
  ["Applied on", (a) => a.appliedOn ?? ""],
  ["Next step", (a) => a.nextStep?.what ?? ""],
  ["Next step on", (a) => (a.nextStep ? `${a.nextStep.date}${a.nextStep.time ? " " + a.nextStep.time : ""}` : "")],
  ["Location", (a) => a.location],
  ["Salary", (a) => a.salary],
  ["Source", (a) => a.source],
  ["Link", (a) => a.url],
  ["Contact", (a) => a.contact],
  ["Notes", (a) => a.notes],
];

function csvCell(value: string): string {
  // a cell starting with = + - or @ runs as a formula in Excel; a leading apostrophe keeps it text
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(apps: Application[]): string {
  const rows = [COLUMNS.map(([name]) => name), ...apps.map((a) => COLUMNS.map(([, get]) => get(a)))];
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

// ------------------------------------------------------------------ reading a backup back in

export type ImportResult = { ok: true; apps: Application[] } | { ok: false; error: string };

const text = (v: unknown, max = 5000): string => (typeof v === "string" ? v.slice(0, max) : "");
const day = (v: unknown): Day | null => (isDay(v) ? v : null);

function nextStep(v: unknown): NextStep | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isDay(o.date)) return null;
  const time = typeof o.time === "string" && /^\d{1,2}:\d{2}$/.test(o.time) ? o.time : undefined;
  return { what: text(o.what, 200), date: o.date, ...(time ? { time } : {}) };
}

function history(v: unknown): HistoryEntry[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((h): h is { stage: Stage; date: Day } => Boolean(h) && STAGES.includes(h.stage) && isDay(h.date))
    .map((h) => ({ stage: h.stage, date: h.date }));
}

/**
 * Accepts a file written by toJson, or a bare array of applications. Anything unexpected is
 * either fixed quietly (a missing field becomes empty) or rejected with a message that says where.
 */
export function parseImport(raw: string, now: Day): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: "That file isn't JSON. Use a file exported from applyboard." };
  }
  const list = Array.isArray(data) ? data : (data as { applications?: unknown })?.applications;
  if (!Array.isArray(list)) {
    return { ok: false, error: "No applications found in that file." };
  }
  if (!Array.isArray(data) && (data as { format?: unknown }).format !== FORMAT) {
    return { ok: false, error: "That file wasn't exported from applyboard." };
  }

  const seen = new Set<string>();
  const apps: Application[] = [];
  for (const [i, item] of list.entries()) {
    const where = `Application ${i + 1}`;
    if (!item || typeof item !== "object") return { ok: false, error: `${where} isn't an application.` };
    const o = item as Record<string, unknown>;
    const company = text(o.company, 200).trim();
    const role = text(o.role, 200).trim();
    if (!company || !role) return { ok: false, error: `${where} has no company or role.` };
    if (!STAGES.includes(o.stage as Stage)) {
      return { ok: false, error: `${where} (${company}) has an unknown stage: ${JSON.stringify(o.stage)}.` };
    }
    let id = text(o.id, 100);
    if (!id || seen.has(id)) id = newId();
    seen.add(id);
    const stage = o.stage as Stage;
    apps.push({
      id,
      company,
      role,
      stage,
      location: text(o.location, 200),
      salary: text(o.salary, 200),
      source: text(o.source, 200),
      url: /^https?:\/\//i.test(text(o.url)) ? text(o.url, 2000) : "",
      contact: text(o.contact, 500),
      notes: text(o.notes, 20000),
      nextStep: nextStep(o.nextStep),
      closedReason:
        stage === "closed" && CLOSED_REASONS.includes(o.closedReason as ClosedReason) ? (o.closedReason as ClosedReason) : null,
      appliedOn: day(o.appliedOn),
      followedUpOn: day(o.followedUpOn),
      history: history(o.history),
      createdOn: day(o.createdOn) ?? now,
    });
  }
  return { ok: true, apps };
}
