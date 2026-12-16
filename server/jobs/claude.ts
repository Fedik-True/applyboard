import { execFile } from "node:child_process";
import { tmpdir } from "node:os";
import type { SearchError } from "../../src/logic/jobSearch";
import { AiError, failure, run, type Assistant } from "./ask";
import { aiPath, cleanEnv } from "./install";

/* Claude through Claude Code, signed in with the user's own plan. The app never sees the sign-in. */

export const MODEL = "claude-sonnet-5-5";
export const EFFORT = "medium";

export const claude: Assistant = {
  status: () => {
    const file = aiPath("claude");
    if (!file) return Promise.resolve("ai-missing");
    const options = { env: cleanEnv(), cwd: tmpdir(), timeout: 20_000, windowsHide: true };
    return new Promise((resolve) => {
      execFile(file, ["auth", "status", "--json"], options, (error, stdout) => {
        if ((error as NodeJS.ErrnoException | null)?.code === "ENOENT") return resolve("ai-missing");
        resolve(readStatus(stdout));
      });
    });
  },

  ask: async ({ system, prompt, schema, signal }) => {
    const args = ["-p", "--model", MODEL, "--effort", EFFORT, "--output-format", "json"];
    // nothing of the user's own setup: no tools, servers, hooks, instructions or saved conversation
    args.push("--tools", "", "--restricted", "--strict-mcp-config", "--setting-sources", "", "--no-session-persistence");
    args.push("--system-prompt", system, "--json-schema", JSON.stringify(schema));
    const { out, err } = await run(aiPath("claude"), { args, input: prompt, signal });
    return readAnswer(out, err);
  },
};

export function readStatus(stdout: string): SearchError | null {
  try {
    const status = JSON.parse(stdout) as { loggedIn?: boolean; authMethod?: string; apiProvider?: string };
    if (!status.loggedIn) return "signed-out";
    // signed in with an API key or through a cloud: that would be billed per use, not taken from the plan
    return /claude\.ai|oauth/i.test(status.authMethod ?? "") && status.apiProvider === "firstParty" ? null : "no-subscription";
  } catch {
    return "ai-failed";
  }
}

export function readAnswer(out: string, err = ""): unknown {
  let answer: {
    is_error?: boolean;
    result?: string;
    structured_output?: unknown;
    api_error_status?: number;
    modelUsage?: object;
  };
  try {
    const parsed = JSON.parse(out);
    answer = Array.isArray(parsed) ? parsed[parsed.length - 1] : parsed;
  } catch {
    throw failure(`${err} ${out}`);
  }
  if (answer.is_error || !answer.structured_output) throw failure(answer.result ?? err, answer.api_error_status);
  // the name may carry a date or a variant at the end
  if (!Object.keys(answer.modelUsage ?? {}).some((name) => name.startsWith(MODEL)))
    throw new AiError("ai-failed", "answered by another model");
  return answer.structured_output;
}
