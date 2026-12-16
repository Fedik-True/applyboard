import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isExample } from "../demo";
import type { Messages } from "../i18n/en";
import type { Application, Day } from "../types";
import type { BoardState } from "./board";
import { loadSearch, saveSearch, SEARCH_KEY, searchKey, type SavedSearch } from "./jobSearch";
import { recall, remember } from "./remember";
import * as server from "./server";
import type { AccountError, User } from "./server";
import { boardKey, deserialize, STORAGE_KEY, type Board } from "./storage";
import { changes, readSearch, receiveSearch, type SyncedSearch } from "./sync";

// ------------------------------------------------------------------ who's signed in

const USER_KEY = "applyboard:account";

/** Remembered here and not only in the server's session, so the right board opens without a connection too. */
function readUser(): User | null {
  try {
    const user = JSON.parse(localStorage.getItem(USER_KEY) ?? "null") as Partial<User> | null;
    return typeof user?.id === "string" && typeof user.email === "string" ? { id: user.id, email: user.email } : null;
  } catch {
    return null;
  }
}

export interface Account {
  user: User | null;
  /** True right after signing in, until the app is started again. */
  fresh: boolean;
  signedIn: (user: User) => void;
  /** Also removes the account's cards from this device; they stay on the server. */
  signOut: () => Promise<void>;
  remove: (password: string) => Promise<void>;
}

export function useAccount(): Account {
  const [user, setUser] = useState(() => (server.accountsAvailable ? readUser() : null));
  const [fresh, setFresh] = useState(false);

  // signed in or out in another tab
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== USER_KEY && e.key !== null) return;
      setUser((current) => {
        const next = readUser();
        return next?.id === current?.id ? current : next;
      });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const forget = () => {
    // the board is taken off the screen first, or it would save itself again
    flushSync(() => setUser(null));
    setFresh(false);
    localStorage.removeItem(USER_KEY);
    if (!user) return;
    localStorage.removeItem(boardKey(user.id));
    localStorage.removeItem(searchKey(user.id));
  };

  return {
    user,
    fresh,
    signedIn: (next) => {
      remember(USER_KEY, JSON.stringify(next));
      setFresh(true);
      setUser(next);
    },
    signOut: async () => {
      // without a connection the session can't be ended on the server, but it's gone from here
      await server.signOut().catch(() => {});
      forget();
    },
    remove: async (password) => {
      await server.deleteAccount(user?.id ?? "", password);
      await server.signOut().catch(() => {});
      forget();
    },
  };
}

// ------------------------------------------------------------------ cards made before signing in

/** The user's own cards on the board without an account; the examples don't count. */
export function cardsWithoutAccount(now: Day): Application[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [];
    const { apps, demo } = deserialize(raw, now, "en");
    return demo ? apps.filter((a) => !isExample(a)) : apps;
  } catch {
    return [];
  }
}

/** Are these cards saved on the account's board? With full storage they may be only on the screen. */
function reallySaved(account: string, cards: Application[]): boolean {
  try {
    const { applications } = JSON.parse(recall(boardKey(account)) ?? "") as { applications: { id: string }[] };
    const ids = new Set(applications.map((a) => a.id));
    // examples somebody kept have got a new id on the way (see own)
    return cards.every((a) => isExample(a) || ids.has(a.id));
  } catch {
    return false;
  }
}

/** Takes the search along. Once the cards are in the account as well, the old copy would only get out of date. */
export function moveToAccount(account: string, cards: Application[]): SavedSearch | null {
  const search = loadSearch(SEARCH_KEY);
  if (search && !loadSearch(searchKey(account))) saveSearch(search, searchKey(account));
  if (reallySaved(account, cards)) {
    localStorage.removeItem(SEARCH_KEY);
    localStorage.removeItem(STORAGE_KEY);
  }
  return loadSearch(searchKey(account));
}

const DECLINED_KEY = "applyboard:left-apart";
export const declined = (account: string) => recall(`${DECLINED_KEY}:${account}`) !== null;
export const decline = (account: string) => remember(`${DECLINED_KEY}:${account}`, "1");

// ------------------------------------------------------------------ keeping the board in sync

export interface SyncStatus {
  state: "syncing" | "synced" | AccountError;
  /** When everything was last the same here and on the server. */
  at: Date | null;
}

export interface Sync extends SyncStatus {
  /** Changes the server doesn't have yet. */
  waiting: number;
  run: () => Promise<boolean>;
}

/** A moment of rest before sending, so that a burst of changes goes in one request. */
const REST = 1000;
const LOOK_AGAIN = 60_000;
/** Somebody else can be faster a few times in a row; not forever. */
const ATTEMPTS = 6;

const synced = ({ criteria, plan, skip }: SavedSearch): SyncedSearch => ({ criteria, plan, skip });

export function useSync(
  account: User | null,
  { state, dispatch }: Pick<Board, "state" | "dispatch">,
  search: SavedSearch | null,
  setSearch: (search: SavedSearch) => void,
  now: Day,
  t: Messages,
): Sync {
  const [status, setStatus] = useState<SyncStatus>({ state: "syncing", at: null });
  const latest = useRef({ state, now, t, setSearch });
  latest.current = { state, now, t, setSearch };
  const running = useRef<Promise<boolean> | null>(null);
  const alive = useRef(true);
  const id = account?.id ?? null;

  const pending = (board: BoardState) => {
    const saved = id ? loadSearch(searchKey(id)) : null;
    return id && board.sync ? changes(board.apps, saved && synced(saved), board.sync) : [];
  };

  const round = async (account: string): Promise<boolean> => {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const items = await server.pull(account, latest.current.state.sync?.cursor ?? 0);
      if (!alive.current) return false;
      if (items.length) {
        const theirs = readSearch(items);
        if (theirs) {
          const mine = loadSearch(searchKey(account));
          const merged = receiveSearch(mine && synced(mine), latest.current.state.sync?.search?.data ?? null, theirs.data);
          latest.current.setSearch(saveSearch({ last: null, ...mine, ...merged }, searchKey(account)));
        }
        const { now: today, t: messages } = latest.current;
        // applied at once, because what to send depends on the result
        flushSync(() => dispatch({ type: "received", items, search: theirs, today, t: messages }));
      }
      const sent = pending(latest.current.state);
      if (!sent.length) return true;
      const accepted = await server.push(account, sent);
      if (!alive.current) return false;
      flushSync(() => dispatch({ type: "stored", sent, accepted }));
      if (accepted.length === sent.length && !pending(latest.current.state).length) return true;
    }
    throw new server.ServerError("server", "other devices keep changing the same cards");
  };

  const run = useCallback((): Promise<boolean> => {
    if (!id) return Promise.resolve(false);
    running.current ??= (async () => {
      setStatus((s) => ({ ...s, state: "syncing" }));
      try {
        const done = await round(id);
        if (alive.current && done) setStatus({ state: "synced", at: new Date() });
        return done;
      } catch (e) {
        const kind = e instanceof server.ServerError ? e.kind : "server";
        if (kind !== "offline") console.warn("[sync]", e);
        if (alive.current) setStatus((s) => ({ ...s, state: kind }));
        return false;
      } finally {
        running.current = null;
      }
    })();
    return running.current;
    // everything that changes is read from "latest"
  }, [id]);

  useEffect(() => {
    alive.current = true;
    if (!id) return;
    void run();
    const look = () => void run();
    // leaving the app sends what's waiting right away, coming back looks for news
    const events = ["online", "focus"] as const;
    for (const event of events) window.addEventListener(event, look);
    document.addEventListener("visibilitychange", look);
    const timer = window.setInterval(() => document.visibilityState === "visible" && look(), LOOK_AGAIN);
    return () => {
      alive.current = false;
      for (const event of events) window.removeEventListener(event, look);
      document.removeEventListener("visibilitychange", look);
      window.clearInterval(timer);
    };
  }, [id, run]);

  const waiting = useMemo(() => pending(state).length, [state.apps, state.sync, search, id]);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => void run(), REST);
    return () => window.clearTimeout(timer);
  }, [waiting, state.apps, search, run]);

  return { ...status, waiting, run };
}
