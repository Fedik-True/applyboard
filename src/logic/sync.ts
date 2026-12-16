import type { Messages } from "../i18n/en";
import type { Application, Day } from "../types";
import { parseImport } from "./io";
import { readCriteria, readPlan, type SavedSearch } from "./jobSearch";

/*
 * Keeping the same board on several devices. Every device has a full copy and works without a
 * connection; it remembers what it last saw on the server ("base"), so it can tell its own changes
 * from the others'. Everything here is plain data in, plain data out; talking to the server is in
 * account.ts.
 *
 * When two devices changed the same card: each text keeps its newest change, and what only one of
 * them changed is never lost. Editing beats deleting.
 */

/** One card, as the server last had it. */
interface Known {
  app: Application;
  position: number;
  rev: number;
}

export interface SyncState {
  cards: Record<string, Known>;
  /** The last job search the server had. */
  search: { data: SyncedSearch; rev: number } | null;
  /** Everything up to this change on the server has been seen. */
  cursor: number;
}

export const NEVER_SYNCED: SyncState = { cards: {}, search: null, cursor: 0 };

/** A row of the server's "items" table. */
export interface Item {
  id: string;
  data: unknown;
  position: number;
  deleted: boolean;
  rev: number;
}

/** The portal report of the last search says something about that device's connection, so it stays there. */
export type SyncedSearch = Pick<SavedSearch, "criteria" | "plan" | "skip">;

const CARD = "card:";
const SEARCH = "search";

/** Compares contents; the server keeps the fields of an object in an order of its own. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const [x, y] = [a, b] as Record<string, unknown>[];
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  return [...keys].every((key) => same(x[key], y[key]));
}

// ------------------------------------------------------------------ the order of cards

/** Indexes of the longest rising run, skipping nulls: the cards that don't have to move. */
function rising(values: (number | null)[]): Set<number> {
  const ends: number[] = []; // ends[n]: where the best run of n + 1 values ends
  const before: number[] = [];
  values.forEach((value, i) => {
    if (value === null) return;
    let n = ends.length;
    while (n > 0 && values[ends[n - 1]]! >= value) n--;
    before[i] = n ? ends[n - 1] : -1;
    ends[n] = i;
  });
  const kept = new Set<number>();
  for (let i = ends.at(-1) ?? -1; i !== -1; i = before[i]) kept.add(i);
  return kept;
}

/**
 * A number for every card, rising from the top. Cards nobody moved keep theirs, so moving one card
 * changes one card on the server and not the whole board.
 */
export function positions(apps: Application[], cards: SyncState["cards"]): number[] {
  const known = apps.map((a) => (Object.hasOwn(cards, a.id) ? cards[a.id].position : null));
  const kept = rising(known);
  const result: number[] = [];
  for (let i = 0; i < apps.length;) {
    if (kept.has(i)) {
      result.push(known[i++]!);
      continue;
    }
    let end = i;
    while (end < apps.length && !kept.has(end)) end++;
    const count = end - i;
    const low = i > 0 ? result[i - 1] : null;
    const high = end < apps.length ? known[end]! : null;
    const step = low !== null && high !== null ? (high - low) / (count + 1) : 1;
    const start = low ?? (high === null ? 0 : high - count - 1);
    // after dozens of moves into the same gap there's no number left in between: count from the start again
    if (step < 1e-6) return apps.map((_, n) => n + 1);
    for (; i < end; i++) result.push(start + step * (result.length - (end - count) + 1));
  }
  return result;
}

// ------------------------------------------------------------------ taking in what others changed

/** Fields that only make sense together: a stage without its history would break the statistics. */
const PROGRESS = ["stage", "history", "closedReason", "appliedOn", "followedUpOn", "nextStep"] as const;
const TEXTS = ["company", "role", "location", "salary", "source", "url", "contact", "notes"] as const;

function mergeCard(mine: Application, base: Application | undefined, theirs: Application): Application {
  // both added it, as after importing the same backup twice: what's here is what the user is looking at
  if (!base) return mine;
  const merged = { ...theirs };
  const take = <K extends keyof Application>(key: K) => void (merged[key] = mine[key]);
  if (PROGRESS.some((key) => !same(mine[key], base[key]))) PROGRESS.forEach(take);
  TEXTS.filter((key) => mine[key] !== base[key]).forEach(take);
  return merged;
}

/** A card from the server goes through the same checks as one from a backup file. */
function readCard(item: Item, now: Day, t: Messages): Application | null {
  const parsed = parseImport(JSON.stringify([item.data]), now, t);
  return parsed.ok && parsed.apps[0]?.id === item.id.slice(CARD.length) ? parsed.apps[0] : null;
}

/** Puts what's new on the server into the board. What was changed here and not sent yet stays. */
export function receive(
  apps: Application[],
  sync: SyncState,
  items: Item[],
  now: Day,
  t: Messages,
): { apps: Application[]; sync: SyncState } {
  const cards = { ...sync.cards };
  const order = positions(apps, sync.cards);
  const board = new Map(apps.map((app, i) => [app.id, { app, position: order[i] }]));
  let { cursor } = sync;

  for (const item of items) {
    cursor = Math.max(cursor, item.rev);
    if (!item.id.startsWith(CARD)) continue;
    const id = item.id.slice(CARD.length);
    const mine = board.get(id);
    const base = Object.hasOwn(cards, id) ? cards[id] : undefined;

    if (item.deleted) {
      // changed here in the meantime: it stays, and goes back to the server as a new card
      if (mine && base && same(mine.app, base.app)) board.delete(id);
      delete cards[id];
      continue;
    }
    const theirs = readCard(item, now, t);
    if (!theirs) continue; // from a newer version of the app, most likely
    cards[id] = { app: theirs, position: item.position, rev: item.rev };
    if (!mine) {
      // either new, or deleted here while somebody was changing it there
      if (base && same(base.app, theirs)) continue; // only moved there: deleting it here still holds
      board.set(id, { app: theirs, position: item.position });
    } else {
      const movedHere = base !== undefined && mine.position !== base.position;
      board.set(id, { app: mergeCard(mine.app, base?.app, theirs), position: movedHere ? mine.position : item.position });
    }
  }
  const sorted = [...board.values()]
    .sort((a, b) => a.position - b.position || (a.app.id < b.app.id ? -1 : 1))
    .map(({ app }) => app);
  return { apps: sorted, sync: { ...sync, cards, cursor } };
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])];

/** The saved job search: the newest wishes win, and ads seen on any device count as seen. */
export function receiveSearch(mine: SyncedSearch | null, base: SyncedSearch | null, theirs: SyncedSearch): SyncedSearch {
  if (!mine || (base && same(mine, base))) return theirs;
  if (same(mine.criteria, theirs.criteria)) {
    return { ...mine, plan: mine.plan ?? theirs.plan, skip: union(theirs.skip, mine.skip) };
  }
  return base && same(mine.criteria, base.criteria) ? theirs : mine;
}

/** The job search among what came from the server, if it's there and makes sense. */
export function readSearch(items: Item[]): SyncState["search"] {
  const item = items.findLast((i) => i.id === SEARCH && !i.deleted);
  const data = item?.data as Partial<SyncedSearch> | undefined;
  const criteria = readCriteria(data?.criteria);
  if (!item || !criteria) return null;
  const skip = Array.isArray(data?.skip) ? data.skip.filter((s) => typeof s === "string") : [];
  return { data: { criteria, plan: readPlan(data?.plan), skip }, rev: item.rev };
}

// ------------------------------------------------------------------ sending what changed here

export interface Change extends Item {
  /** What exactly is being sent, to be remembered once the server has it. */
  sent: { app: Application; position: number } | SyncedSearch | null;
}

export function changes(apps: Application[], search: SyncedSearch | null, sync: SyncState): Change[] {
  const order = positions(apps, sync.cards);
  const list: Change[] = [];
  apps.forEach((app, i) => {
    const base = Object.hasOwn(sync.cards, app.id) ? sync.cards[app.id] : undefined;
    const position = order[i];
    if (base && base.position === position && same(base.app, app)) return;
    const sent = { app, position };
    list.push({ id: CARD + app.id, data: app, position, deleted: false, rev: base?.rev ?? 0, sent });
  });
  const here = new Set(apps.map((a) => a.id));
  for (const [id, base] of Object.entries(sync.cards)) {
    if (here.has(id)) continue;
    list.push({ id: CARD + id, data: null, position: base.position, deleted: true, rev: base.rev, sent: null });
  }
  if (search && !(sync.search && same(sync.search.data, search))) {
    list.push({ id: SEARCH, data: search, position: 0, deleted: false, rev: sync.search?.rev ?? 0, sent: search });
  }
  return list;
}

/** The server has stored these. Others stay changed, and are sent again after taking in what's new. */
export function stored(sync: SyncState, sent: Change[], accepted: { id: string; rev: number }[]): SyncState {
  const revs = new Map(accepted.map(({ id, rev }) => [id, rev]));
  const next: SyncState = { ...sync, cards: { ...sync.cards } };
  for (const change of sent) {
    const rev = revs.get(change.id);
    if (rev === undefined) continue;
    if (change.id === SEARCH) next.search = { data: change.sent as SyncedSearch, rev };
    else if (change.sent && "app" in change.sent) next.cards[change.id.slice(CARD.length)] = { ...change.sent, rev };
    else delete next.cards[change.id.slice(CARD.length)];
  }
  return next;
}

// ------------------------------------------------------------------ what's remembered between visits

/** Null when it can't be read: then everything is compared with the server from the beginning. */
export function readSync(value: unknown): SyncState | null {
  const v = value as Partial<SyncState> | null;
  if (!v || typeof v !== "object" || typeof v.cursor !== "number" || !v.cards || typeof v.cards !== "object") return null;
  const usable = Object.values(v.cards).every(
    (c) => c && typeof c.app === "object" && typeof c.position === "number" && typeof c.rev === "number",
  );
  return usable ? { cards: v.cards, cursor: v.cursor, search: v.search ?? null } : null;
}
