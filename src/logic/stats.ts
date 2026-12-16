import type { Application, ClosedReason, Day, Stage } from "../types";
import { addDays, daysBetween, weekStart } from "./dates";

const reached = (app: Application, stage: Stage) => app.stage === stage || app.history.some((h) => h.stage === stage);

/** They answered: an interview, an offer, or at least a rejection. Silence and withdrawing don't count. */
function heardBack(app: Application): boolean {
  if (reached(app, "interview") || reached(app, "offer")) return true;
  return (
    app.stage === "closed" &&
    (app.closedReason === "rejected" || app.closedReason === "declined" || app.closedReason === "accepted")
  );
}

/** The first day something came back from them. */
function firstAnswer(app: Application): Day | null {
  if (!app.appliedOn) return null;
  const answer = app.history.find(
    (h) =>
      h.date >= app.appliedOn! && (h.stage === "interview" || h.stage === "offer" || (h.stage === "closed" && heardBack(app))),
  );
  return answer?.date ?? null;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export interface Funnel {
  applied: number;
  heardBack: number;
  interview: number;
  offer: number;
}

export interface WeekCount {
  week: Day; // Monday
  count: number;
}

export interface SourceRow {
  /** Empty for applications where nobody filled it in. */
  source: string;
  applied: number;
  interview: number;
}

export interface Stats {
  funnel: Funnel;
  /** Share of sent applications that got any answer, 0 to 1; null before the first one. */
  responseRate: number | null;
  interviewRate: number | null;
  medianDaysToAnswer: number | null;
  waiting: number;
  perWeek: WeekCount[];
  bySource: SourceRow[];
  closed: { reason: ClosedReason | "unknown"; count: number }[];
}

export function computeStats(apps: Application[], now: Day, weeks = 10): Stats {
  // a card moved back to the wishlist keeps its old date, but it isn't a sent application any more
  const sent = apps.filter((a) => a.appliedOn && a.stage !== "wishlist");
  const funnel: Funnel = {
    applied: sent.length,
    heardBack: sent.filter(heardBack).length,
    interview: sent.filter((a) => reached(a, "interview")).length,
    offer: sent.filter((a) => reached(a, "offer")).length,
  };

  const answerTimes = sent
    .map((a) => {
      const answer = firstAnswer(a);
      return answer ? daysBetween(a.appliedOn!, answer) : null;
    })
    .filter((d): d is number => d !== null);

  const thisWeek = weekStart(now);
  const perWeek: WeekCount[] = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const week = addDays(thisWeek, -7 * i);
    const end = addDays(week, 7);
    perWeek.push({ week, count: sent.filter((a) => a.appliedOn! >= week && a.appliedOn! < end).length });
  }

  // "LinkedIn", "linkedin " and "LinkedIn" are one source; the first spelling seen is the one shown
  const sources = new Map<string, SourceRow>();
  for (const a of sent) {
    const name = a.source.trim();
    const key = name.toLowerCase();
    const row = sources.get(key) ?? { source: name, applied: 0, interview: 0 };
    row.applied++;
    if (reached(a, "interview")) row.interview++;
    sources.set(key, row);
  }

  const closedCounts = new Map<ClosedReason | "unknown", number>();
  for (const a of apps.filter((x) => x.stage === "closed")) {
    const reason = a.closedReason ?? "unknown";
    closedCounts.set(reason, (closedCounts.get(reason) ?? 0) + 1);
  }

  return {
    funnel,
    responseRate: sent.length ? funnel.heardBack / sent.length : null,
    interviewRate: sent.length ? funnel.interview / sent.length : null,
    medianDaysToAnswer: median(answerTimes),
    waiting: apps.filter((a) => a.stage === "applied").length,
    perWeek,
    bySource: [...sources.values()].sort(
      (a, b) =>
        Number(a.source === "") - Number(b.source === "") ||
        b.applied - a.applied ||
        b.interview - a.interview ||
        a.source.localeCompare(b.source),
    ),
    closed: [...closedCounts.entries()].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
  };
}
