import type { AiName } from "../../src/logic/ai";

/*
 * robots.txt: what a site allows programs to read. The pages end up with an assistant, so a site that
 * shuts out that one by name is left alone too, not only one that shuts out everybody.
 */

interface Rule {
  allow: boolean;
  path: string;
}

const NAMES: Record<AiName, string[]> = {
  claude: ["claude-user", "anthropic-ai"],
  gemini: ["google-extended"],
  codex: ["chatgpt-user"],
};

export function parseRobots(text: string): Map<string, Rule[]> {
  const groups = new Map<string, Rule[]>();
  let agents: string[] = [];
  let inRules = false;
  for (const line of text.split(/\r?\n/)) {
    const m = line.replace(/#.*/, "").match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const field = m[1].toLowerCase();
    if (field === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      agents.push(m[2].toLowerCase());
      if (!groups.has(m[2].toLowerCase())) groups.set(m[2].toLowerCase(), []);
    } else if (field === "allow" || field === "disallow") {
      inRules = true;
      if (m[2]) for (const agent of agents) groups.get(agent)!.push({ allow: field === "allow", path: m[2] });
    }
  }
  return groups;
}

function matches(pattern: string, path: string): boolean {
  const open = !pattern.endsWith("$");
  const parts = (open ? pattern : pattern.slice(0, -1)).split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp(`^${parts.join(".*")}${open ? "" : "$"}`).test(path);
}

/** The longest matching rule decides, and allowing wins a tie, as RFC 9309 says. */
function permits(rules: Rule[], path: string): boolean {
  const hits = rules.filter((r) => matches(r.path, path)).sort((a, b) => b.path.length - a.path.length || +b.allow - +a.allow);
  return hits[0]?.allow ?? true;
}

export function allowed(groups: Map<string, Rule[]>, url: string, ai: AiName = "claude"): boolean {
  const { pathname, search } = new URL(url);
  const path = pathname + search;
  const readable = [path];
  try {
    readable.push(decodeURIComponent(path));
  } catch {
    /* not valid percent-encoding: the raw form is enough */
  }
  const relevant = ["*", ...NAMES[ai]].map((name) => groups.get(name)).filter((rules) => rules !== undefined);
  return relevant.every((rules) => readable.every((p) => permits(rules, p)));
}
