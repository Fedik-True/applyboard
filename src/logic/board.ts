import type { Application, Day, Draft, Stage } from "../types";
import { newId } from "./io";

export interface BoardState {
  apps: Application[];
  /** True while the example data is on the board, so the app can offer to clear it. */
  demo: boolean;
  /** The last deleted card and where it was, for Undo. */
  deleted: { app: Application; index: number } | null;
}

export type Action =
  | { type: "add"; draft: Draft; today: Day }
  | { type: "update"; id: string; patch: Partial<Application>; today: Day }
  | { type: "move"; id: string; stage: Stage; beforeId: string | null; today: Day }
  | { type: "followedUp"; id: string; today: Day }
  | { type: "remove"; id: string }
  | { type: "undoRemove" }
  | { type: "dismissUndo" }
  | { type: "keepExamples" }
  | { type: "replace"; apps: Application[]; demo: boolean };

const sent = (stage: Stage) => stage !== "wishlist";

/** What changes when a card lands in another stage, apart from the stage itself. */
function enterStage(app: Application, stage: Stage, today: Day): Application {
  if (app.stage === stage) return app;
  const next: Application = { ...app, stage, history: [...app.history, { stage, date: today }] };
  if (sent(stage) && !next.appliedOn) next.appliedOn = today;
  if (stage === "closed") next.nextStep = null;
  else next.closedReason = null;
  // a new stage restarts the "no reply" clock
  next.followedUpOn = null;
  return next;
}

export function reducer(state: BoardState, action: Action): BoardState {
  switch (action.type) {
    case "add": {
      const { draft, today } = action;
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
        id: newId(),
        history: [{ stage, date: today }],
        createdOn: today,
      };
      if (sent(stage) && !app.appliedOn) app.appliedOn = today;
      return { ...state, apps: [app, ...state.apps], deleted: null };
    }

    case "update": {
      const apps = state.apps.map((a) => {
        if (a.id !== action.id) return a;
        const { stage, ...rest } = action.patch;
        let next: Application = { ...a, ...rest };
        if (stage && stage !== a.stage) next = enterStage(next, stage, action.today);
        return next;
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

    case "replace":
      return { apps: action.apps, demo: action.demo, deleted: null };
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

/** Matches company, role, location, source and notes; every word has to match somewhere. */
export function matches(app: Application, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = [app.company, app.role, app.location, app.source, app.notes, app.contact].join(" ").toLowerCase();
  return words.every((w) => haystack.includes(w));
}
