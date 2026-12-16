// @vitest-environment node
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/* The repository is public. This goes through every file that a commit of everything would publish. */

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1e8 });
const inGit = existsSync(".git");
const files = inGit
  ? [...new Set(git("ls-files", "-co", "--exclude-standard", "-z").split("\0"))].filter((f) => f && existsSync(f))
  : [];

const FORBIDDEN: [what: string, pattern: RegExp][] = [
  ["the address of a database", /\b[a-z]{20}\.supabase\.(co|in)\b/g],
  ["a Supabase key", /\bsb_(publishable|secret)_[\w-]{10,}/g],
  ["a token", /\beyJ[\w-]{15,}\.[\w-]{15,}\./g],
  ["a key of an AI or GitHub", /\b(sk-[\w-]{20,}|AIza[\w-]{30,}|gh[pousr]_\w{30,}|github_pat_\w{20,})/g],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g],
  ["an invitation code", /\b(?!XXXX)[0-9A-Z]{4}(-[0-9A-Z]{4}){4}\b/g],
  ["somebody's home folder", /\/home\/(?!user\b|runner\b)[a-z]\w+|[A-Z]:\\Users\\(?!user\b)\w+/g],
];
/** Addresses that belong to nobody, and those of programs. */
const NOBODY = /[@.](example|test|invalid|localhost)(\.(com|org|net|test))?$|^(noreply|git)@|@applyboard$/i;

describe.runIf(inGit)("the public repository", () => {
  it("has no keys, no database, nobody's sign-in or cards", () => {
    expect(files.length).toBeGreaterThan(50);
    const found: string[] = [];
    for (const file of files) {
      if (/(^|\/)\.env(\.(?!example$)|$)|(^|\/)applyboard-[^/]*\.(json|csv)$|\.(ics|sqlite|db|dump|pem|key)$/.test(file))
        found.push(file);
      if (file === "package-lock.json") continue;
      const text = readFileSync(file, "latin1");
      for (const [what, pattern] of FORBIDDEN)
        for (const [match] of text.matchAll(pattern)) found.push(`${file}: ${what} (${match})`);
      if (/\.(png|ico|icns)$/.test(file)) continue;
      for (const [address] of text.matchAll(/\b[\w.+-]+@[\w-]+(\.[\w-]+)*\.[a-z]{2,}\b/gi)) {
        if (!NOBODY.test(address)) found.push(`${file}: an e-mail address (${address})`);
      }
    }
    expect(found).toEqual([]);
  });

  it("ignores what people keep next to the code", () => {
    const kept = [
      ".env",
      ".env.local",
      ".env.production",
      "applyboard-16.12.2026.json",
      "applyboard-16.12.2026.csv",
      "x.ics",
      "release/a",
    ];
    expect(
      git("check-ignore", "--no-index", ...kept)
        .trim()
        .split("\n"),
    ).toEqual(kept);
  });

  it("explains the settings without giving them away", () => {
    expect(readFileSync(".env.example", "utf8")).toMatch(/^VITE_SUPABASE_URL=\nVITE_SUPABASE_KEY=$/m);
  });
});
