export const STAGES = ["wishlist", "applied", "interview", "offer", "closed"] as const;
export type Stage = (typeof STAGES)[number];

export const STAGE_INFO: Record<Stage, { label: string; empty: string }> = {
  wishlist: { label: "Want to apply", empty: "Jobs you've found but not applied to yet." },
  applied: { label: "Applied", empty: "Drag a card here once the application is sent." },
  interview: { label: "Interviewing", empty: "Calls, interviews, test tasks." },
  offer: { label: "Offer", empty: "Nothing yet. It'll come." },
  closed: { label: "Closed", empty: "Rejections, no replies, and the one you took." },
};

export const CLOSED_REASONS = ["rejected", "no-reply", "withdrew", "declined", "accepted"] as const;
export type ClosedReason = (typeof CLOSED_REASONS)[number];

export const CLOSED_LABEL: Record<ClosedReason, string> = {
  rejected: "Rejected",
  "no-reply": "No reply",
  withdrew: "I withdrew",
  declined: "I declined the offer",
  accepted: "Accepted",
};

/** A day, as "2026-12-13". Times of day don't matter for any of this. */
export type Day = string;

export interface NextStep {
  what: string;
  date: Day;
  time?: string; // "10:00"
}

export interface HistoryEntry {
  stage: Stage;
  date: Day;
}

export interface Application {
  id: string;
  company: string;
  role: string;
  stage: Stage;
  location: string;
  salary: string;
  source: string;
  url: string;
  contact: string;
  notes: string;
  nextStep: NextStep | null;
  closedReason: ClosedReason | null;
  /** The day the application was sent; set the first time it leaves the wishlist. */
  appliedOn: Day | null;
  /** The last time you followed up; the follow-up reminder counts from here. */
  followedUpOn: Day | null;
  /** Every stage change, oldest first. */
  history: HistoryEntry[];
  createdOn: Day;
}

export type Draft = Partial<Omit<Application, "id" | "history" | "createdOn">> & Pick<Application, "company" | "role">;
