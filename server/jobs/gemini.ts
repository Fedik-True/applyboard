import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SearchError } from "../../src/logic/jobSearch";
import { AiError, failure, run, type Assistant } from "./ask";
import { aiPath, cleanEnv } from "./install";

/*
 * Gemini through Google's Antigravity CLI. It can't be started without tools, so it's forbidden to use
 * them: the rules below go before anything the user has allowed, and the first attempt ends the search.
 */

export const MODEL = "gemini-4-hydrogen-medium";

const SETTINGS = {
  toolPermission: "strict",
  permissions: {
    allow: [],
    ask: [],
    deny: ["read_file(*)", "write_file(*)", "read_url(*)", "execute_url(*)", "command(*)", "mcp(*)"],
  },
};
/** Ways of ending an answer or noting down a plan; they touch nothing. */
const HARMLESS = ["finish", "update_steps"];

const NO_TOOLS = "Answer from the text below alone. Don't use any tools: no files, no commands, no web, no other agents.";

export const gemini: Assistant = {
  status: () => {
    const file = aiPath("gemini");
    if (!file) return Promise.resolve("ai-missing");
    const options = { env: cleanEnv(), cwd: tmpdir(), timeout: 20_000, windowsHide: true };
    return new Promise((resolve) => {
      execFile(file, ["login", "--status"], options, (error, stdout, stderr) =>
        resolve(readStatus(error as NodeJS.ErrnoException | null, `${stdout}${stderr}`)),
      );
    });
  },

  ask: async ({ system, prompt, schema, signal }) => {
    const file = aiPath("gemini");
    // a folder with nothing in it, as it looks around where it's started
    const cwd = await mkdtemp(join(tmpdir(), "applyboard-"));
    let conversation = "";
    try {
      const args = ["--model", MODEL, "--disable-slash-commands", "--settings", JSON.stringify(SETTINGS)];
      args.push(
        "--input-format",
        "stream-json",
        "--output-format",
        "stream-json",
        "--json-schema",
        JSON.stringify(schema),
        "-p=",
      );
      // the prompt is too long for a command line, above all on Windows
      const input = `${JSON.stringify({ event: "user", message: { content: `${system}\n${NO_TOOLS}\n\n${prompt}` } })}\n`;
      const onLine = (line: string) => {
        const event = parse(line);
        conversation ||= event?.conversation_id ?? "";
        checkStep(event);
      };
      const { out, err } = await run(file, { args, input, signal, cwd, onLine });
      return readAnswer(out, err);
    } finally {
      // it saves every conversation; only this one is the app's to delete
      if (file && conversation) await forget(file, conversation);
      await rm(cwd, { recursive: true, force: true }).catch(() => {});
    }
  },
};

const forget = (file: string, conversation: string) =>
  new Promise<void>((resolve) => {
    const options = { env: cleanEnv(), cwd: tmpdir(), timeout: 10_000, windowsHide: true };
    execFile(file, ["conversations", "clean", "--yes", conversation], options, () => resolve());
  });

export function readStatus(error: { code?: string | number | null } | null, text: string): SearchError | null {
  if (error?.code === "ENOENT") return "ai-missing";
  if (error) return /not signed in/i.test(text) ? "signed-out" : "ai-failed";
  if (/not signed in/i.test(text)) return "signed-out";
  // through a cloud project or a key it would be billed per use
  return /api.?key|application default|cloud project/i.test(text) ? "no-subscription" : null;
}

interface Event {
  event?: string;
  conversation_id?: string;
  step_update?: { step_type?: string; tool_name?: string };
  result?: { status?: string; error?: string; response?: string; structured_output?: unknown };
}

function parse(line: string): Event | null {
  try {
    return JSON.parse(line) as Event;
  } catch {
    return null; // not everything it prints is an event
  }
}

export function checkStep(event: Event | null) {
  const step = event?.step_update;
  if (step?.step_type === "tool" && !HARMLESS.includes(step.tool_name ?? "")) {
    throw new AiError("ai-failed", `wanted to use a tool: ${step.tool_name}`);
  }
}

export function readAnswer(out: string, err = ""): unknown {
  const result = out
    .split("\n")
    .map(parse)
    .findLast((event) => event?.event === "result")?.result;
  if (result?.status !== "SUCCESS" || !result.structured_output) throw failure(result?.error || result?.response || err || out);
  return result.structured_output;
}
