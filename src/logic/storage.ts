import { useEffect, useReducer, useRef, useState } from "react";
import { demoApps, refreshExamples } from "../demo";
import { en } from "../i18n/en";
import type { Lang } from "../i18n/languages";
import type { Day } from "../types";
import { reducer, type Action, type BoardState } from "./board";
import { FORMAT, parseImport, VERSION } from "./io";
import { NEVER_SYNCED, readSync } from "./sync";

export const STORAGE_KEY = "applyboard:v1";
export const UNREADABLE_KEY = `${STORAGE_KEY}:unreadable`;

/** Every account has a board of its own on this device, apart from the one used without an account. */
export const boardKey = (account: string | null) => (account ? `${STORAGE_KEY}:${account}` : STORAGE_KEY);

/** No timestamp in here: the same board must give the same string, or two open tabs would ping-pong. */
export function serialize(state: BoardState): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, demo: state.demo, applications: state.apps, sync: state.sync });
}

/** Null when it isn't a board this version can read. */
function parseSaved(raw: string, now: Day): BoardState | null {
  // the messages never reach anyone here, so any language will do
  const parsed = parseImport(raw, now, en);
  if (!parsed.ok) return null;
  const saved = JSON.parse(raw) as { demo?: unknown; sync?: unknown };
  const demo = saved.demo === true;
  // examples keep up with the calendar, or a visitor coming back next month would find them all overdue
  return {
    apps: demo ? refreshExamples(parsed.apps, now) : parsed.apps,
    demo,
    deleted: null,
    sync: readSync(saved.sync) ?? undefined,
  };
}

export function deserialize(raw: string | null, now: Day, lang: Lang, account: string | null = null): BoardState {
  if (account) {
    const state = raw === null ? null : deserialize(raw, now, lang);
    return { apps: state?.apps ?? [], demo: false, deleted: null, sync: state?.sync ?? NEVER_SYNCED };
  }
  if (raw === null) return { apps: demoApps(now, lang), demo: true, deleted: null };
  const saved = parseSaved(raw, now);
  if (saved) return saved;
  // never throw the user's data away silently: keep the broken copy next to it
  try {
    localStorage.setItem(UNREADABLE_KEY, raw);
  } catch {
    /* storage full or blocked: the app still offers the copy for download */
  }
  return { apps: [], demo: false, deleted: null };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // private mode in some browsers
  }
}

export interface Board {
  state: BoardState;
  dispatch: (action: Action) => void;
  /** False while the browser refuses to save, so the app can say so instead of losing work quietly. */
  saved: boolean;
  /** What was in storage at startup, if it couldn't be read. */
  unreadable: string | null;
}

/** The account has to stay the same for as long as the component lives; App gives it a key. */
export function useBoard(now: Day, lang: Lang, account: string | null = null): Board {
  const key = boardKey(account);
  const [initial] = useState(() => {
    const raw = read(key);
    return { raw, state: deserialize(raw, now, lang, account), unreadable: raw !== null && !parseSaved(raw, now) ? raw : null };
  });
  const [state, dispatch] = useReducer(reducer, initial.state);
  const [saved, setSaved] = useState(true);

  // what this tab last read or wrote; anything else in storage comes from another tab
  const known = useRef(initial.raw);

  useEffect(() => {
    try {
      const text = serialize(state);
      if (read(key) !== text) localStorage.setItem(key, text);
      known.current = text;
      setSaved(true);
    } catch {
      // quota exceeded or storage blocked: the board still works for this visit
      setSaved(false);
    }
  }, [state, key]);

  // cards already on the board follow the language too, as long as they're still the example texts
  const shownLang = useRef<Lang | null>(null);
  useEffect(() => {
    if (shownLang.current !== lang) dispatch({ type: "translateExamples", lang });
    shownLang.current = lang;
  }, [lang]);

  // Another tab changed the board: show the same thing here. The storage event says so right away, but
  // a frozen tab or a page in the back/forward cache misses it, so look again on coming back. Without
  // that, the next change made here would save the old board over the new one.
  useEffect(() => {
    const sync = () => {
      const raw = read(key);
      if (raw === null || raw === known.current) return;
      const next = parseSaved(raw, now);
      // something unreadable over there is no reason to lose the good copy here
      if (!next) return;
      known.current = raw;
      dispatch({ type: "replace", apps: next.apps, demo: next.demo, sync: next.sync });
    };
    const events = ["storage", "focus", "pageshow"] as const;
    for (const event of events) window.addEventListener(event, sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      for (const event of events) window.removeEventListener(event, sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [now, key]);

  return { state, dispatch, saved, unreadable: initial.unreadable };
}
