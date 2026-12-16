import type { AiName } from "./ai";
import { newId } from "./io";
import { HELPER_HEADER, SEARCH_ERRORS, type SearchError, type SearchEvent, type SearchRequest } from "./jobSearch";

/*
 * The browser's side of the job search. The work is done by a helper that runs next to the app
 * (server/jobs), because a web page can neither read other sites nor start programs.
 */

const API = "/api/jobs";
const HEADERS = { [HELPER_HEADER]: "1" };

/** The desktop app serves its pages itself, under an address no browser has. */
export const isDesktop = () => window.location.protocol === "app:";

/** Only on the user's own computer, never on the public demo: there's no helper there to ask. */
export async function helperAvailable(): Promise<boolean> {
  if (!isDesktop() && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname)) return false;
  try {
    const response = await fetch(`${API}/status`, { headers: HEADERS });
    return response.ok && ((await response.json()) as { helper?: string }).helper === "applyboard";
  } catch {
    return false;
  }
}

export interface AiState {
  /** Null when a search can start. */
  problem: SearchError | null;
  /** The system the helper runs on, as Node calls it. */
  platform: string;
}

/** Asks the assistant's program on this computer whether it's signed in. Costs nothing from its limits. */
export async function aiState(ai: AiName): Promise<AiState | null> {
  try {
    const response = await fetch(`${API}/ai?name=${ai}`, { headers: HEADERS });
    if (!response.ok) return null;
    const { problem, platform } = (await response.json()) as AiState;
    return { problem: SEARCH_ERRORS.find((e) => e === problem) ?? null, platform };
  } catch {
    return null;
  }
}

/** Opens a terminal with the sign-in; false when the user has to do it. */
export async function openLogin(ai: AiName): Promise<boolean> {
  try {
    const response = await fetch(`${API}/login?name=${ai}`, { method: "POST", headers: HEADERS });
    return response.ok && ((await response.json()) as { opened?: boolean }).opened === true;
  } catch {
    return false;
  }
}

/** Runs a search and reports everything that happens. Always ends with "done" or "error", unless it was cancelled. */
export async function runSearch(
  request: SearchRequest,
  signal: AbortSignal,
  onEvent: (event: SearchEvent) => void,
): Promise<void> {
  let finished = false;
  const id = newId();
  // the desktop app doesn't tell its helper that nobody is listening any more, so say it
  const cancel = () => {
    const body = JSON.stringify({ id });
    const headers = { ...HEADERS, "content-type": "application/json" };
    void fetch(`${API}/cancel`, { method: "POST", headers, body, keepalive: true }).catch(() => {});
  };
  signal.addEventListener("abort", cancel);
  const handle = (line: string) => {
    if (!line.trim() || signal.aborted) return;
    const event = JSON.parse(line) as SearchEvent;
    if (event.type === "done" || event.type === "error") finished = true;
    onEvent(event.type === "error" && !SEARCH_ERRORS.includes(event.error) ? { type: "error", error: "ai-failed" } : event);
  };
  try {
    const response = await fetch(`${API}/search`, {
      method: "POST",
      headers: { ...HEADERS, "content-type": "application/json" },
      body: JSON.stringify({ ...request, id }),
      signal,
    });
    if (!response.ok || !response.body) throw new Error(`helper: ${response.status}`);
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop() ?? "";
      lines.forEach(handle);
    }
    handle(rest);
  } catch (e) {
    if (!signal.aborted) console.warn("[jobs]", e);
  }
  signal.removeEventListener("abort", cancel);
  // the helper was stopped in the middle, or never ran
  if (!finished && !signal.aborted) onEvent({ type: "error", error: "connection" });
}
