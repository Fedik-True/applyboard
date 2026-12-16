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
import type { Messages } from "../i18n/en";
import { formatDay, isDay, parseTime } from "./dates";

export const FORMAT = "applyboard";
export const VERSION = 1;

/** The longest texts a backup can carry. The editor stops typing at the same length, so nothing gets cut later. */
export const MAX = {
  company: 200,
  role: 200,
  step: 200,
  location: 200,
  salary: 200,
  source: 200,
  url: 2000,
  contact: 500,
  notes: 20000,
};

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export function toJson(apps: Application[], now: Date = new Date()): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: now.toISOString(), applications: apps }, null, 2);
}

const COLUMNS: [Exclude<keyof Messages["csv"], "delimiter">, (a: Application, t: Messages) => string][] = [
  ["company", (a) => a.company],
  ["role", (a) => a.role],
  ["stage", (a, t) => t.stage[a.stage].label],
  ["closedReason", (a, t) => (a.closedReason ? t.closedReason[a.closedReason] : "")],
  ["appliedOn", (a) => (a.appliedOn && a.stage !== "wishlist" ? formatDay(a.appliedOn) : "")],
  ["nextStep", (a) => a.nextStep?.what ?? ""],
  ["nextStepOn", (a) => (a.nextStep ? [formatDay(a.nextStep.date), a.nextStep.time].filter(Boolean).join(" ") : "")],
  ["location", (a) => a.location],
  ["salary", (a) => a.salary],
  ["source", (a) => a.source],
  ["link", (a) => a.url],
  ["contact", (a) => a.contact],
  ["notes", (a) => a.notes],
];

function csvCell(value: string): string {
  // a cell starting with = + - or @ runs as a formula in Excel; a leading apostrophe keeps it text
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(apps: Application[], t: Messages): string {
  const rows = [COLUMNS.map(([name]) => t.csv[name]), ...apps.map((a) => COLUMNS.map(([, get]) => get(a, t)))];
  return rows.map((r) => r.map(csvCell).join(t.csv.delimiter)).join("\r\n") + "\r\n";
}

// ------------------------------------------------------------------ reading a backup back in

export type ImportResult = { ok: true; apps: Application[] } | { ok: false; error: string };

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.slice(0, max) : "");
const day = (v: unknown): Day | null => (isDay(v) ? v : null);

function nextStep(v: unknown): NextStep | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (!isDay(o.date)) return null;
  const time = typeof o.time === "string" ? parseTime(o.time) : null;
  return { what: text(o.what, MAX.step), date: o.date, ...(time ? { time } : {}) };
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
export function parseImport(raw: string, now: Day, t: Messages): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, error: t.importError.notJson };
  }
  const list = Array.isArray(data) ? data : (data as { applications?: unknown })?.applications;
  if (!Array.isArray(list)) {
    return { ok: false, error: t.importError.noApplications };
  }
  if (!Array.isArray(data)) {
    const { format, version } = data as { format?: unknown; version?: unknown };
    if (format !== FORMAT) return { ok: false, error: t.importError.wrongFormat };
    if (typeof version === "number" && version > VERSION) return { ok: false, error: t.importError.newerVersion };
  }

  const seen = new Set<string>();
  const apps: Application[] = [];
  for (const [i, item] of list.entries()) {
    if (!item || typeof item !== "object") return { ok: false, error: t.importError.notAnApplication(i + 1) };
    const o = item as Record<string, unknown>;
    const company = text(o.company, MAX.company).trim();
    const role = text(o.role, MAX.role).trim();
    if (!company || !role) return { ok: false, error: t.importError.missingName(i + 1) };
    if (!STAGES.includes(o.stage as Stage)) {
      return { ok: false, error: t.importError.unknownStage(i + 1, company, JSON.stringify(o.stage)) };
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
      location: text(o.location, MAX.location),
      salary: text(o.salary, MAX.salary),
      source: text(o.source, MAX.source),
      url: /^https?:\/\//i.test(text(o.url, MAX.url)) ? text(o.url, MAX.url) : "",
      contact: text(o.contact, MAX.contact),
      notes: text(o.notes, MAX.notes),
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
