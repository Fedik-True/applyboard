import type { Messages } from "../i18n/en";
import type { Application, Day } from "../types";
import { daysBetween, relativeDay } from "./dates";

/** When to nudge: a reply usually comes within a week or two, or not at all. */
export const FOLLOW_UP_AFTER = 7;
export const GIVE_UP_AFTER = 30;
const SOON = 7;

export type AttentionKind = "overdue" | "today" | "soon" | "follow-up" | "stale";

export interface Attention {
  kind: AttentionKind;
  /** Short text for the card: "Tomorrow", "No reply for 9 days". */
  label: string;
  /** What's due, when there's a planned next step. */
  what?: string;
  /** Sort key: the day it's about, and the time when there is one. */
  at: string;
}

const RANK: Record<AttentionKind, number> = { overdue: 0, today: 1, soon: 2, "follow-up": 3, stale: 4 };

function silentSince(app: Application): Day | null {
  if (!app.appliedOn) return null;
  // the last thing that happened: applying, an interview step, or your own follow-up
  const days = [app.appliedOn, app.followedUpOn, app.history.at(-1)?.date].filter((d): d is Day => Boolean(d));
  return days.sort().at(-1) ?? null;
}

export function attentionFor(app: Application, now: Day, t: Messages): Attention | null {
  if (app.stage === "closed") return null;

  if (app.nextStep?.date) {
    const { what, date, time } = app.nextStep;
    const diff = daysBetween(now, date);
    const when = relativeDay(date, now, t) + (time ? `, ${time}` : "");
    const label = when[0].toUpperCase() + when.slice(1);
    // a step without a time comes before the timed ones that day
    const at = time ? `${date} ${time}` : date;
    if (diff < 0) {
      return { kind: "overdue", label: diff === -1 ? t.upNext.overdueYesterday : t.upNext.overdue(-diff), what, at };
    }
    if (diff === 0) return { kind: "today", label, what, at };
    if (diff <= SOON) return { kind: "soon", label, what, at };
    return null;
  }

  if (app.stage === "applied" || app.stage === "interview") {
    const since = silentSince(app);
    if (!since) return null;
    const waited = daysBetween(since, now);
    const label = app.stage === "applied" ? t.upNext.noReply(waited) : t.upNext.noNews(waited);
    if (app.stage === "applied" && waited >= GIVE_UP_AFTER) {
      return { kind: "stale", label, at: since };
    }
    if (waited >= FOLLOW_UP_AFTER + (app.stage === "interview" ? 3 : 0)) {
      return { kind: "follow-up", label, at: since };
    }
  }
  return null;
}

export interface UpNextItem {
  app: Application;
  attention: Attention;
}

/** Everything that needs you, most urgent first. */
export function upNext(apps: Application[], now: Day, t: Messages): UpNextItem[] {
  return apps
    .map((app) => ({ app, attention: attentionFor(app, now, t) }))
    .filter((x): x is UpNextItem => x.attention !== null)
    .sort((a, b) => {
      const rank = RANK[a.attention.kind] - RANK[b.attention.kind];
      if (rank !== 0) return rank;
      // planned steps: soonest first; silences: longest first
      return a.attention.at < b.attention.at ? -1 : a.attention.at > b.attention.at ? 1 : 0;
    });
}
