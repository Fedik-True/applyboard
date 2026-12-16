export const STAGES = ["wishlist", "applied", "interview", "offer", "closed"] as const;
export type Stage = (typeof STAGES)[number];

export const CLOSED_REASONS = ["rejected", "no-reply", "withdrew", "declined", "accepted"] as const;
export type ClosedReason = (typeof CLOSED_REASONS)[number];

/** A day, as "2026-12-13": sorts as text and never depends on the language. People see "13.12.2026". */
export type Day = string;

export interface NextStep {
  what: string;
  date: Day;
  time?: string; // "09:30", always 24-hour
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
  /** The day the application was sent; null for a job you never applied to. */
  appliedOn: Day | null;
  /** The last time you followed up; the follow-up reminder counts from here. */
  followedUpOn: Day | null;
  /** Every stage change, oldest first. */
  history: HistoryEntry[];
  createdOn: Day;
}

export type Draft = Partial<Omit<Application, "id" | "history" | "createdOn">> & Pick<Application, "company" | "role">;
