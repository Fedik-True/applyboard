import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SearchError } from "../../src/logic/jobSearch";
import { AiError, failure, run, type Assistant } from "./ask";
import { aiPath, cleanEnv } from "./install";

/* ChatGPT's models through OpenAI's Codex CLI, signed in with the user's own ChatGPT account. */

/** The one that comes with every ChatGPT account, also a free one. */
export const MODEL = "gpt-6-luna";
export const EFFORT = "medium";

/** Everything that lets it do more than answer. Without the first three it can't start anything. */
const NEEDED_OFF = ["shell_tool", "unified_exec", "code_mode_host"];
const TOOLS = [
  ...NEEDED_OFF,
  ...["apps", "plugins", "remote_plugin", "hooks", "multi_agent", "view_image", "image_generation", "goals", "sleep_tool"],
  ...["browser_use", "browser_use_external", "in_app_browser", "computer_use", "tool_suggest", "skill_mcp_dependency_install"],
  ...["worktrees", "shell_snapshot"],
];

const call = (args: string[]) =>
  new Promise<{ error: { code?: string | number | null; message: string } | null; text: string }>((resolve) => {
    const file = aiPath("codex");
    if (!file) return resolve({ error: Object.assign(new Error("not installed"), { code: "ENOENT" }), text: "" });
    const options = { env: cleanEnv(), cwd: tmpdir(), timeout: 20_000, windowsHide: true };
    execFile(file, args, options, (error, stdout, stderr) => resolve({ error, text: `${stdout}\n${stderr}` }));
  });

export const codex: Assistant = {
  status: async () => {
    const { error, text } = await call(["login", "status"]);
    return error?.code === "ENOENT" ? "ai-missing" : readStatus(text);
  },

  ask: async ({ system, prompt, schema, signal }) => {
    const { error, text } = await call(["features", "list"]);
    if (error) throw new AiError(error.code === "ENOENT" ? "ai-missing" : "ai-failed", error.message);
    const cwd = await mkdtemp(join(tmpdir(), "applyboard-"));
    try {
      const shape = join(cwd, "schema.json");
      await writeFile(shape, JSON.stringify(schema));
      // nothing of the user's own setup, no saved conversation, and no way to write or run anything
      const args = [
        "exec",
        "--ignore-user-config",
        "--ignore-rules",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
      ];
      args.push("--model", MODEL, "-c", `model_reasoning_effort="${EFFORT}"`, "-c", 'approval_policy="never"');
      args.push("-c", 'web_search="disabled"', "-c", "project_doc_max_bytes=0", "-c", "skills.bundled.enabled=false");
      args.push(...switchOff(text), "--json", "--output-schema", shape, "-");
      const { out, err } = await run(aiPath("codex"), { args, input: `${system}\n\n${prompt}`, signal, cwd });
      return readAnswer(out, err);
    } finally {
      await rm(cwd, { recursive: true, force: true }).catch(() => {});
    }
  },
};

/** It refuses to start over a feature it doesn't know, so only those this version has are switched off. */
export function switchOff(features: string): string[] {
  const known = new Set([...features.matchAll(/^(\w+)\s/gm)].map((m) => m[1]));
  // a version that calls them something else could run commands, and that's not worth a job search
  const gone = NEEDED_OFF.filter((name) => !known.has(name));
  if (gone.length) throw new AiError("ai-failed", `can't switch off ${gone.join(", ")} in this version`);
  return TOOLS.filter((name) => known.has(name)).flatMap((name) => ["--disable", name]);
}

export function readStatus(text: string): SearchError | null {
  if (/not logged in/i.test(text)) return "signed-out";
  if (/logged in using chatgpt/i.test(text)) return null;
  // with a key it would be billed per use
  return /logged in/i.test(text) ? "no-subscription" : "ai-failed";
}

export function readAnswer(out: string, err = ""): unknown {
  let answer: string | undefined;
  let problem = "";
  for (const line of out.split("\n")) {
    try {
      const event = JSON.parse(line) as {
        type?: string;
        message?: string;
        error?: { message?: string };
        item?: { type?: string; text?: string };
      };
      if (event.type === "item.completed" && event.item?.type === "agent_message") answer = event.item.text;
      if (event.type === "error" || event.type === "turn.failed") problem = event.error?.message ?? event.message ?? problem;
      if (event.type === "turn.completed") problem = "";
    } catch {
      /* not an event */
    }
  }
  if (problem || answer === undefined) throw failure(problem || err || out);
  try {
    return JSON.parse(answer);
  } catch {
    throw new AiError("ai-failed", answer);
  }
}
