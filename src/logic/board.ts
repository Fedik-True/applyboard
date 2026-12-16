import { isExample, translateExample } from "../demo";
import type { Lang } from "../i18n/languages";
import type { Application, Day, Draft, HistoryEntry, Stage } from "../types";
import type { Messages } from "../i18n/en";
import { newId } from "./io";
import { receive, stored, type Change, type Item, type SyncState } from "./sync";

export interface BoardState {
  apps: Application[];
  /** True while the example data is on the board, so the app can offer to clear it. */
  demo: boolean;
  /** The last deleted card and where it was, for Undo. */
  deleted: { app: Application; index: number } | null;
  /** On the board of an account: what its server last had. Kept with the cards, so the two can't get out of step. */
  sync?: SyncState;
}

export type Action =
  | { type: "add"; draft: Draft; today: Day }
  /** Found offers, best first. The ids come from outside, so that Undo knows which cards to take back. */
  | { type: "addMany"; cards: { id: string; draft: Draft }[]; today: Day }
  | { type: "removeMany"; ids: string[] }
  | { type: "update"; id: string; patch: Partial<Application>; today: Day }
  | { type: "move"; id: string; stage: Stage; beforeId: string | null; today: Day }
  | { type: "followedUp"; id: string; today: Day }
  | { type: "stepDone"; id: string; today: Day }
  /** Puts back a card as it was before a one-click change. */
  | { type: "restore"; app: Application }
  | { type: "remove"; id: string }
  | { type: "undoRemove" }
  | { type: "dismissUndo" }
  | { type: "keepExamples" }
  | { type: "clearExamples" }
  | { type: "translateExamples"; lang: Lang }
  | { type: "replace"; apps: Application[]; demo: boolean; sync?: SyncState }
  /** Cards made before signing in. */
  | { type: "adopt"; apps: Application[] }
  /** News from the server, and what it has accepted from here. */
  | { type: "received"; items: Item[]; search: SyncState["search"]; today: Day; t: Messages }
  | { type: "stored"; sent: Change[]; accepted: { id: string; rev: number }[] };

/** Being in one of these means an application was sent. Closed doesn't: a posting can vanish before you apply. */
const sent = (stage: Stage) => stage !== "wishlist" && stage !== "closed";

/** What changes when a card lands in another stage, apart from the stage itself. */
function enterStage(app: Application, stage: Stage, today: Day): Application {
  if (app.stage === stage) return app;
  const [previous, last] = app.history.slice(-2);
  // dropped in the wrong column and moved straight back: that's a slip, not two events
  const slip = last?.date === today && last.stage === app.stage && previous?.stage === stage;
  const history = slip ? app.history.slice(0, -1) : [...app.history, { stage, date: today }];
  const next: Application = { ...app, stage, history };
  // leaving the wishlist is when it's sent; a date left from an earlier attempt doesn't count
  if (sent(stage) && (!next.appliedOn || (app.stage === "wishlist" && !slip))) next.appliedOn = today;
  if (stage === "closed") next.nextStep = null;
  else next.closedReason = null;
  // a new stage restarts the "no reply" clock
  next.followedUpOn = null;
  return next;
}

const WRITTEN = ["company", "role", "location", "salary", "source", "url", "contact", "notes"] as const;

/**
 * An example the user has rewritten is theirs from then on. It gets an ordinary id, so clearing the
 * examples can't take it away, and its dates stop moving along with the calendar.
 */
function adopt(before: Application, after: Application): Application {
  if (!isExample(before)) return after;
  const step = (a: Application) => JSON.stringify([a.nextStep?.what, a.nextStep?.date, a.nextStep?.time]);
  // closing a card drops its step without anyone having typed anything
  const stepWritten = after.nextStep !== null && step(before) !== step(after);
  const rewritten = stepWritten || WRITTEN.some((key) => before[key] !== after[key]);
  return rewritten ? { ...after, id: newId() } : after;
}

/** The application date can be typed in later or corrected; the history has to say the same day. */
function dateApplication(app: Application): Application {
  const { appliedOn, stage } = app;
  if (!appliedOn || stage === "wishlist") return app;
  const index = app.history.findIndex((h) => h.stage === "applied");
  const entry: HistoryEntry = { stage: "applied", date: appliedOn };
  const before = (index === -1 ? app.history.filter((h) => h.stage === "wishlist") : app.history.slice(0, index)).map((h) =>
    h.date > appliedOn ? { ...h, date: appliedOn } : h,
  );
  const after = index === -1 ? app.history.filter((h) => h.stage !== "wishlist") : app.history.slice(index + 1);
  return { ...app, history: [...before, entry, ...after] };
}

function newCard(draft: Draft, id: string, today: Day): Application {
  const stage = draft.stage ?? "wishlist";
  const app: Application = {
    location: "",
    salary: "",
    source: "",
    url: "",
    contact: "",
    notes: "",
    nextStep: null,
    closedReason: null,
    appliedOn: null,
    followedUpOn: null,
    ...draft,
    company: draft.company.trim(),
    role: draft.role.trim(),
    stage,
    id,
    history: [{ stage, date: today }],
    createdOn: today,
  };
  if (sent(stage) && !app.appliedOn) app.appliedOn = today;
  return draft.appliedOn ? dateApplication(app) : app;
}

/**
 * Examples somebody decided to keep become ordinary cards in an account. Their texts follow the language
 * of the app, and two devices in two languages would keep translating them back and forth.
 */
export const own = (apps: Application[]) => apps.map((a) => (isExample(a) ? { ...a, id: newId() } : a));

export function reducer(state: BoardState, action: Action): BoardState {
  switch (action.type) {
    case "add":
      return { ...state, apps: [newCard(action.draft, newId(), action.today), ...state.apps], deleted: null };

    case "addMany":
      return { ...state, apps: [...action.cards.map(({ id, draft }) => newCard(draft, id, action.today)), ...state.apps] };

    case "removeMany":
      return { ...state, apps: state.apps.filter((a) => !action.ids.includes(a.id)) };

    case "update": {
      const apps = state.apps.map((a) => {
        if (a.id !== action.id) return a;
        const { stage, ...rest } = action.patch;
        let next: Application = { ...a, ...rest };
        if (stage && stage !== a.stage) {
          next = enterStage(next, stage, action.today);
          // a date typed in together with the new stage wins over today
          if (rest.appliedOn !== undefined) next.appliedOn = rest.appliedOn;
        }
        if (rest.appliedOn && rest.appliedOn !== a.appliedOn) next = dateApplication(next);
        return adopt(a, next);
      });
      return { ...state, apps };
    }

    case "move": {
      const current = state.apps.find((a) => a.id === action.id);
      if (!current) return state;
      return { ...state, apps: place(state.apps, enterStage(current, action.stage, action.today), action.beforeId) };
    }

    case "followedUp":
      return { ...state, apps: state.apps.map((a) => (a.id === action.id ? { ...a, followedUpOn: action.today } : a)) };

    case "stepDone":
      // doing something together is news too, so the "no news" clock starts over
      return {
        ...state,
        apps: state.apps.map((a) => (a.id === action.id ? { ...a, nextStep: null, followedUpOn: action.today } : a)),
      };

    case "restore":
      return { ...state, apps: state.apps.map((a) => (a.id === action.app.id ? action.app : a)) };

    case "remove": {
      const index = state.apps.findIndex((a) => a.id === action.id);
      if (index === -1) return state;
      return { ...state, apps: state.apps.filter((a) => a.id !== action.id), deleted: { app: state.apps[index], index } };
    }

    case "undoRemove": {
      if (!state.deleted) return state;
      const apps = [...state.apps];
      apps.splice(Math.min(state.deleted.index, apps.length), 0, state.deleted.app);
      return { ...state, apps, deleted: null };
    }

    case "dismissUndo":
      return state.deleted ? { ...state, deleted: null } : state;

    case "keepExamples":
      return { ...state, demo: false };

    case "clearExamples":
      // anything the user added next to the examples stays
      return { ...state, apps: state.apps.filter((a) => !isExample(a)), demo: false, deleted: null };

    case "translateExamples":
      return { ...state, apps: state.apps.map((a) => translateExample(a, action.lang)) };

    case "replace":
      return { ...state, apps: action.apps, demo: action.demo, deleted: null, sync: action.sync ?? state.sync };

    case "adopt": {
      const here = new Set(state.apps.map((a) => a.id));
      return { ...state, apps: [...own(action.apps).filter((a) => !here.has(a.id)), ...state.apps] };
    }

    case "received": {
      if (!state.sync) return state;
      const { apps, sync } = receive(state.apps, state.sync, action.items, action.today, action.t);
      return { ...state, apps, sync: { ...sync, search: action.search ?? sync.search } };
    }

    case "stored":
      return state.sync ? { ...state, sync: stored(state.sync, action.sent, action.accepted) } : state;
  }
}

/**
 * Puts a card into the list right before another card, or at the end of its stage. The order of
 * the whole list is the order within each column, so one array is enough to remember both.
 */
export function place(apps: Application[], card: Application, beforeId: string | null): Application[] {
  const rest = apps.filter((a) => a.id !== card.id);
  let index = beforeId ? rest.findIndex((a) => a.id === beforeId && a.stage === card.stage) : -1;
  if (index === -1) {
    const lastInStage = rest.map((a) => a.stage).lastIndexOf(card.stage);
    index = lastInStage === -1 ? rest.length : lastInStage + 1;
  }
  rest.splice(index, 0, card);
  return rest;
}

export function columnsOf(apps: Application[]): Record<Stage, Application[]> {
  const columns: Record<Stage, Application[]> = { wishlist: [], applied: [], interview: [], offer: [], closed: [] };
  for (const a of apps) columns[a.stage].push(a);
  return columns;
}

/** "Serverovňa" and "serverovna" are the same word to someone typing in a hurry. */
export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Other cards for the same company, so nobody applies to one place twice by accident. */
export function sameCompany(apps: Application[], company: string): Application[] {
  const name = fold(company).trim();
  return name ? apps.filter((a) => fold(a.company).trim() === name) : [];
}

/** Matches everything you'd remember a job by; every word has to match somewhere. */
export function matches(app: Application, query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const step = app.nextStep?.what ?? "";
  const haystack = fold([app.company, app.role, app.location, app.salary, app.source, app.notes, app.contact, step].join(" "));
  return words.every((w) => haystack.includes(w));
}
