import { useCallback, useEffect, useState } from "react";
import { HELPER_HEADER } from "./jobSearch";
import { isDesktop } from "./helper";

/* New versions of the desktop app. The app itself (electron/update.ts) looks for them and installs them. */

export interface UpdateState {
  /** The version that's running. */
  version: string;
  state: "none" | "available" | "downloading" | "ready" | "installing" | "failed";
  /** The version that can be installed. */
  next?: string;
  percent?: number;
}

const ask = async (path: string, method = "GET"): Promise<UpdateState | null> => {
  try {
    const response = await fetch(path, { method, headers: { [HELPER_HEADER]: "1" } });
    return response.ok ? ((await response.json()) as UpdateState) : null;
  } catch {
    return null;
  }
};

/**
 * Null on the web, where a page is always the newest one. Once the new version is downloaded, the app starts
 * again by itself, but not while something is `open`: a half-written card or a running search would be lost.
 */
export function useUpdate(open: boolean): { update: UpdateState | null; install: () => void } {
  const [update, setUpdate] = useState<UpdateState | null>(null);
  const busy = update?.state === "downloading" || update?.state === "installing";

  const look = useCallback(async () => {
    const state = await ask("/api/update");
    if (state) setUpdate(state);
  }, []);

  useEffect(() => {
    if (!isDesktop()) return;
    void look();
    // it only asks the app next door, so it can be often
    const timer = window.setInterval(() => void look(), busy ? 500 : 20_000);
    return () => window.clearInterval(timer);
  }, [look, busy]);

  const send = useCallback(async (what: "install" | "restart") => {
    const state = await ask(`/api/update/${what}`, "POST");
    if (state) setUpdate(state);
  }, []);

  const ready = update?.state === "ready";
  useEffect(() => {
    if (ready && !open) void send("restart");
  }, [ready, open, send]);

  // clicked again while it waits: the user knows better
  return { update, install: () => void send(ready ? "restart" : "install") };
}
