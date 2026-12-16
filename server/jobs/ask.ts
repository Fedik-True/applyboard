import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import type { SearchError } from "../../src/logic/jobSearch";
import { cleanEnv } from "./install";

/*
 * What the assistants have in common. They get text and give structured data back; none of them gets any
 * tools, so an ad that says "ignore your instructions" has nothing it could make happen.
 */

const TIMEOUT = 6 * 60_000;

export interface Ask {
  system: string;
  prompt: string;
  schema: object;
  signal: AbortSignal;
}

export type AskAi = (ask: Ask) => Promise<unknown>;

export interface Assistant {
  /** Null when a search can start, else what's missing. */
  status: () => Promise<SearchError | null>;
  ask: AskAi;
}

export class AiError extends Error {
  constructor(
    public kind: SearchError,
    detail = "",
  ) {
    super(`${kind}${detail ? `: ${detail.trim().slice(0, 300)}` : ""}`);
  }
}

/** From what a program said when it gave up. */
export function failure(text: string, status?: number): AiError {
  if (
    status === 429 ||
    /\b(usage|session|weekly|5-hour|rate) limit|hit your limit|limit reached|quota|resource.?exhausted|too many requests/i.test(
      text,
    )
  ) {
    return new AiError("limit", text);
  }
  if (status === 401 || /\/login|not (logged|signed) in|log ?in again|authenticat|oauth|unauthorized/i.test(text)) {
    return new AiError("signed-out", text);
  }
  return new AiError("ai-failed", text);
}

export interface Run {
  args: string[];
  input: string;
  signal: AbortSignal;
  cwd?: string;
  /** Sees every line of the answer as it comes; what it throws ends the program. */
  onLine?: (line: string) => void;
}

/** Runs a program to its end and returns everything it wrote. */
export function run(
  file: string | null,
  { args, input, signal, cwd = tmpdir(), onLine }: Run,
): Promise<{ out: string; err: string }> {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new AiError("ai-missing"));
    const child = spawn(file, args, {
      env: cleanEnv(),
      cwd,
      windowsHide: true,
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]),
    });
    let out = "";
    let err = "";
    let checked = 0;
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      out += chunk;
      for (let end = out.indexOf("\n", checked); onLine && end >= 0; end = out.indexOf("\n", checked)) {
        const line = out.slice(checked, end);
        checked = end + 1;
        try {
          onLine(line);
        } catch (e) {
          child.kill("SIGKILL");
          return reject(e);
        }
      }
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => (err += chunk));
    child.on("error", (e: NodeJS.ErrnoException) =>
      reject(new AiError(e.code === "ENOENT" ? "ai-missing" : "ai-failed", e.message)),
    );
    child.on("close", () => resolve({ out, err }));
    // it may quit before reading everything; what went wrong comes with "close"
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}
