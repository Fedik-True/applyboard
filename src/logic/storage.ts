import { useEffect, useReducer } from "react";
import { demoApps } from "../demo";
import type { Day } from "../types";
import { reducer, type Action, type BoardState } from "./board";
import { FORMAT, parseImport, VERSION } from "./io";

export const STORAGE_KEY = "applyboard:v1";

/** No timestamp in here: the same board must give the same string, or two open tabs would ping-pong. */
export function serialize(state: BoardState): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, demo: state.demo, applications: state.apps });
}

export function deserialize(raw: string | null, now: Day): BoardState {
  if (raw === null) return { apps: demoApps(now), demo: true, deleted: null };
  const parsed = parseImport(raw, now);
  if (!parsed.ok) {
    // never throw the user's data away silently: keep the broken copy next to it
    try {
      localStorage.setItem(`${STORAGE_KEY}:unreadable`, raw);
    } catch {
      /* storage full or blocked: nothing more to do */
    }
    return { apps: [], demo: false, deleted: null };
  }
  const demo = (JSON.parse(raw) as { demo?: unknown }).demo === true;
  return { apps: parsed.apps, demo, deleted: null };
}

function read(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // private mode in some browsers
  }
}

export function useBoard(now: Day): [BoardState, (action: Action) => void] {
  const [state, dispatch] = useReducer(reducer, undefined, () => deserialize(read(), now));

  useEffect(() => {
    try {
      const text = serialize(state);
      if (read() !== text) localStorage.setItem(STORAGE_KEY, text);
    } catch {
      /* quota exceeded or storage blocked: the board still works for this visit */
    }
  }, [state]);

  // another tab changed the board: show the same thing here
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || e.newValue === null) return;
      const next = deserialize(e.newValue, now);
      dispatch({ type: "replace", apps: next.apps, demo: next.demo });
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [now]);

  return [state, dispatch];
}
