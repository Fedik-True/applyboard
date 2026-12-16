// @vitest-environment node
import { mkdirSync, chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, request, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiError, type Ask, type Assistant } from "../server/jobs/ask";
import { claude as claudeCode, EFFORT, MODEL, readAnswer, readStatus } from "../server/jobs/claude";
import * as codexCli from "../server/jobs/codex";
import * as agy from "../server/jobs/gemini";
import { decode, extractAds, readDetail, readPosted } from "../server/jobs/html";
import { isAdOf, PORTALS, queryFor, type Portal } from "../server/jobs/portals";
import { allowed, parseRobots } from "../server/jobs/robots";
import { search } from "../server/jobs/search";
import { aiPath, cleanEnv, terminalCommand } from "../server/jobs/install";
import { createHelper, createService } from "../server/jobs/service";
import type { AiName } from "../src/logic/ai";
import { HELPER_HEADER, type Criteria, type Plan, type SearchEvent } from "../src/logic/jobSearch";

const criteria: Criteria = { position: "tester", location: "Trnava", distance: 30, remote: false, wishes: "", limit: 5 };
const plan: Plan = {
  placeKnown: true,
  anywhere: false,
  centerCountry: "sk",
  terms: { sk: ["tester", "QA"], cz: ["tester"] },
  titleWords: ["tester", "qa"],
  towns: { sk: [{ name: "Nové Mesto nad Váhom", region: "Trenčiansky kraj" }], cz: [] },
};

describe("reading a page", () => {
  const isAd = (url: URL) => /^\/job\/\d+/.test(url.pathname);

  it("finds each ad once, with the text around its link", () => {
    const html = `<nav><a href="/about">About</a></nav>
      <div><a class=x href="&#x2F;job&#x2F;1?search_id=2"><img></a><h2><a href='/job/1'>Tester &amp; QA</a></h2><p>Firma s.r.o. &bull; Trnava</p></div>
      <div><a data-id="2"
         href="https://jobs.example/job/2">Účtovník</a> Nitra</div>
      <script>var x = '<a href="/job/3">no</a>'</script><!-- <a href="/job/4">no</a> -->`;
    expect(extractAds(html, "https://jobs.example/list", isAd)).toEqual([
      { url: "https://jobs.example/job/1?search_id=2", text: "Tester & QA Firma s.r.o. • Trnava" },
      { url: "https://jobs.example/job/2", text: "Účtovník Nitra" },
    ]);
  });

  it("follows the base address of the page", () => {
    const html = `<base href="https://jobs.example/"><a href="job/7/x">Ad</a>`;
    expect(extractAds(html, "https://jobs.example/deep/list", isAd)[0].url).toBe("https://jobs.example/job/7/x");
  });

  it("doesn't choke on broken links and entities", () => {
    expect(extractAds(`<a href="http://[">x</a><a href="javascript:alert(1)">y</a>`, "https://jobs.example", isAd)).toEqual([]);
    expect(decode("&#99999999; &unknown; &#8364;")).toBe("&#99999999; &unknown; €");
  });

  it.each(["<script ", "<!--", "<nav ", "<", "<a ", "<a href='/job/1'>x", "<script type=application/ld+json>", "<svg><script>"])(
    "gets through megabytes of %j quickly",
    (piece) => {
      const html = piece.repeat(4_000_000 / piece.length);
      const started = performance.now();
      extractAds(html, "https://jobs.example/", isAd);
      readDetail(html);
      readPosted(html);
      expect(performance.now() - started).toBeLessThan(5000);
    },
    60_000,
  );

  it("finds out when the ad was published", () => {
    expect(readPosted('<script>{"datePosted": "2026-11-26T08:00:00+01:00"}</script>')).toBe("2026-11-26");
    expect(readPosted('{"datePosted":"26.11.2026"}')).toBe("2026-11-26");
    expect(readPosted('{"datePosted":"soon"}')).toBeNull();
    expect(readPosted("<p>26.11.2026</p>")).toBeNull();
    // the date at the end of a long page isn't cut off with the rest
    expect(readDetail(`<h1>Tester</h1>${"word ".repeat(2000)}Dátum zverejnenia: 26.11.2026`)).toMatch(
      /… zverejnenia: 26\.11\.2026$/,
    );
  });

  it("prefers the data published for search engines, else takes the text from the heading on", () => {
    const job = {
      "@type": "JobPosting",
      title: "Tester",
      hiringOrganization: { name: "Firma" },
      description: "&lt;p&gt;Testing&lt;/p&gt;",
    };
    const ld = `<script type="application/ld+json">${JSON.stringify({ "@graph": [{ "@type": "WebPage" }, job] })}</script>`;
    expect(readDetail(`${ld}<p>menu</p>`)).toMatch(/"title":"Tester".*Firma.* Testing$/);
    expect(readDetail(`<script type="application/ld+json">{broken</script><p>menu</p><h1>Tester</h1><p>Trnava</p>`)).toBe(
      "Tester Trnava",
    );
  });
});

describe("robots.txt", () => {
  const may = (text: string, path: string) => allowed(parseRobots(text), `https://jobs.example${path}`);

  it("lets the longest rule decide, with wildcards", () => {
    const text = "User-agent: *\nDisallow: /*hledat=\nDisallow: /private\nAllow: /private/jobs # comment\nDisallow: /*.pdf$";
    expect(may(text, "/?hledat=x")).toBe(false);
    expect(may(text, "/private/x")).toBe(false);
    expect(may(text, "/private/jobs/1")).toBe(true);
    expect(may(text, "/a.pdf")).toBe(false);
    expect(may(text, "/a.pdf?x")).toBe(true);
    expect(may("", "/anything")).toBe(true);
    expect(may("User-agent: *\nDisallow:", "/anything")).toBe(true);
  });

  it("respects a site that shuts out Claude by name", () => {
    const text = "User-agent: GPTBot\nUser-agent: Claude-User\nDisallow: /\n\nUser-agent: *\nAllow: /";
    expect(may(text, "/jobs")).toBe(false);
    // only the one that's doing the search counts
    const groups = parseRobots(text);
    expect(allowed(groups, "https://x.sk/jobs", "gemini")).toBe(true);
    expect(allowed(parseRobots("User-agent: ChatGPT-User\nDisallow: /"), "https://x.sk/jobs", "codex")).toBe(false);
    expect(may("User-agent: GPTBot\nDisallow: /", "/jobs")).toBe(true);
  });
});

describe("the list of job sites", () => {
  const query = queryFor("sk", criteria, plan)!;
  const read = async () => ({ text: JSON.stringify({ results: [{ id: 734250, text: "Brno" }] }) });

  it("has proper addresses for every site, with and without a place", async () => {
    const brno = {
      ...plan,
      centerCountry: "cz" as const,
      towns: { sk: [], cz: [{ name: "Brno", region: "Jihomoravský kraj" }] },
    };
    const everywhere = { ...plan, anywhere: true, centerCountry: "other" as const, towns: { sk: [], cz: [] } };
    for (const portal of PORTALS) {
      for (const p of [portal.country === "sk" ? plan : brno, everywhere]) {
        const q = queryFor(portal.country, criteria, p);
        expect(q, portal.name).not.toBeNull();
        const urls = await portal.urls(q!, read);
        if (!portal.load) expect(urls.length, portal.name).toBeGreaterThan(0);
        for (const url of urls) {
          expect(new URL(url).protocol).toBe("https:");
          expect(url, portal.name).not.toMatch(/undefined|null|\[object|NaN|\s/);
        }
      }
    }
    expect(new Set(PORTALS.map((p) => p.name)).size).toBe(PORTALS.length);
  });

  it("writes towns the way sites do", async () => {
    const profesia = PORTALS.find((p) => p.name === "Profesia.sk")!;
    expect((await profesia.urls(query, read))[0]).toBe(
      "https://www.profesia.sk/praca/nove-mesto-nad-vahom/?search_anywhere=tester&radius=radius30",
    );
  });

  it("recognises ads, and only on the site itself", () => {
    const is = (name: string, url: string) =>
      isAdOf(
        PORTALS.find((p) => p.name === name)!,
        new URL(url),
      );
    expect(is("Profesia.sk", "https://www.profesia.sk/praca/firma/O5401508")).toBe(true);
    expect(is("Profesia.sk", "https://www.profesia.sk/praca/trnava/")).toBe(false);
    expect(is("Profesia.sk", "https://evilprofesia.sk/praca/firma/O5401508")).toBe(false);
    expect(is("Jobs.cz", "https://fio.jobs.cz/pd/2001577649?rps=1")).toBe(true);
    expect(is("Jobs.cz", "https://beta.jobs.cz/firma/k0-x/nabidka/ba528ee4-73ce-4daa-a61b-9c2e4bbb1675/")).toBe(true);
    expect(is("Práce-brigády", "https://www.prace-brigady.cz/inzerat.php?id=5931569")).toBe(true);
  });

  it("leaves out a country with nothing near enough, unless remote work is welcome", () => {
    expect(queryFor("cz", criteria, plan)).toBeNull();
    expect(queryFor("cz", { ...criteria, remote: true }, plan)).toMatchObject({ towns: [], center: null });
    const slovakia = { ...plan, anywhere: true, towns: { sk: [], cz: [] } };
    expect(queryFor("sk", criteria, slovakia)).not.toBeNull();
    expect(queryFor("cz", criteria, slovakia)).toBeNull();
  });
});

describe("Claude Code", () => {
  let dir: string;
  const path = process.env.PATH;
  /** Puts a stand-in for the real program first on the PATH, so nothing is spent. */
  const fake = (script: string) => {
    writeFileSync(join(dir, "claude"), `#!${process.execPath}\n${script}`);
    chmodSync(join(dir, "claude"), 0o755);
    vi.stubEnv("PATH", `${dir}${delimiter}${path}`);
  };
  const ask = (patch: Partial<Ask> = {}) =>
    claudeCode.ask({
      system: "Sys",
      prompt: "ahoj ľščť",
      schema: { type: "object" },
      signal: new AbortController().signal,
      ...patch,
    });

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "applyboard-"));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true });
  });

  it("always runs Sonnet 5.5 with medium effort, without tools, API keys or the user's settings", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "not-a-key");
    vi.stubEnv("ANTHROPIC_BASE_URL", "http://elsewhere");
    vi.stubEnv("CLAUDECODE", "1");
    fake(`let input = ""; process.stdin.on("data", (c) => (input += c)).on("end", () => console.log(JSON.stringify({
      structured_output: { args: process.argv.slice(2), input, env: Object.keys(process.env).filter((k) => /^(ANTHROPIC|CLAUDE)/.test(k)) },
      modelUsage: { "claude-sonnet-5-5": {} } })));`);
    const { args, input, env } = (await ask()) as { args: string[]; input: string; env: string[] };
    const after = (flag: string) => args[args.indexOf(flag) + 1];
    expect([MODEL, EFFORT]).toEqual(["claude-sonnet-5-5", "medium"]);
    expect([after("--model"), after("--effort"), after("--tools"), after("--setting-sources")]).toEqual([MODEL, EFFORT, "", ""]);
    expect(input).toBe("ahoj ľščť");
    expect(env).toEqual([]);
    expect(cleanEnv({ CLAUDE_CONFIG_DIR: "/x", ANTHROPIC_API_KEY: "k", HOME: "/h" })).toEqual({
      CLAUDE_CONFIG_DIR: "/x",
      HOME: "/h",
    });
  });

  it("is stopped when the search is cancelled", async () => {
    const mark = join(dir, "started");
    fake(`require("fs").writeFileSync(${JSON.stringify(mark)}, String(process.pid)); setInterval(() => {}, 1000);`);
    const controller = new AbortController();
    const answer = ask({ signal: controller.signal });
    const failed = expect(answer).rejects.toThrow();
    await vi.waitFor(() => expect(existsSync(mark) && readFileSync(mark, "utf8")).toBeTruthy(), 5000);
    controller.abort();
    await failed;
    const pid = Number(readFileSync(mark, "utf8"));
    await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow(), 5000);
  });

  it("is found even when the app was started without a terminal's PATH", () => {
    const put = (...path: string[]) => {
      mkdirSync(join(dir, ...path.slice(0, -1)), { recursive: true });
      writeFileSync(join(dir, ...path), "");
      return join(dir, ...path);
    };
    const usual = put(".local", "bin", "claude");
    expect(aiPath("claude", { PATH: "/nowhere" }, "linux", dir)).toBe(usual);
    const first = put("first", "claude");
    expect(aiPath("claude", { PATH: `/nowhere:${join(dir, "first")}` }, "linux", dir)).toBe(first);
    // Windows: npm's script on the PATH can't be started directly, the program next to it can
    const npm = put("npm", "node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe");
    put("npm", "claude.cmd");
    expect(aiPath("claude", { Path: "", APPDATA: dir }, "win32", dir)).toBe(npm);
    const native = put(".local", "bin", "claude.exe");
    expect(aiPath("claude", { Path: "", APPDATA: dir }, "win32", dir)).toBe(native);
  });

  it("opens a terminal with the sign-in, whatever terminal there is", () => {
    writeFileSync(join(dir, "kitty"), "");
    const linux = terminalCommand("claude", "/opt/my apps/claude", { PATH: dir }, "linux");
    expect(linux).toMatchObject({
      file: "kitty",
      args: ["sh", "-c", expect.any(String), "/opt/my apps/claude", "auth", "login"],
    });
    expect(terminalCommand("claude", "/claude", { PATH: "/nowhere" }, "linux")).toBeNull();
    const windows = terminalCommand("claude", "C:\\Users\\Jana N\\claude.exe", {}, "win32");
    expect(windows?.args[0]).toContain('""C:\\Users\\Jana N\\claude.exe" auth login"');
  });

  it("doesn't hand an AppImage's own libraries to other programs", () => {
    const env = { APPDIR: "/tmp/.mount_x", PATH: "/tmp/.mount_x/usr/bin:/usr/bin", LD_LIBRARY_PATH: "/tmp/.mount_x/usr/lib" };
    expect(cleanEnv(env)).toEqual({ APPDIR: "/tmp/.mount_x", PATH: "/usr/bin" });
  });

  it("says when it isn't installed", async () => {
    vi.stubEnv("PATH", dir);
    vi.stubEnv("HOME", dir);
    expect(await claudeCode.status()).toBe("ai-missing");
    await expect(ask()).rejects.toMatchObject({ kind: "ai-missing" });
  });

  it("starts only with a plan signed in", () => {
    const status = (o: object) => readStatus(JSON.stringify(o));
    expect(status({ loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty" })).toBeNull();
    expect(status({ loggedIn: false })).toBe("signed-out");
    expect(status({ loggedIn: true, authMethod: "api_key", apiProvider: "firstParty" })).toBe("no-subscription");
    expect(status({ loggedIn: true, authMethod: "claude.ai", apiProvider: "bedrock" })).toBe("no-subscription");
    expect(readStatus("what?")).toBe("ai-failed");
  });

  it("explains what went wrong", () => {
    const kind = (out: object | string) => {
      try {
        readAnswer(typeof out === "string" ? out : JSON.stringify(out));
      } catch (e) {
        return (e as AiError).kind;
      }
    };
    expect(kind({ is_error: true, result: "You've hit your session limit · resets 21:00" })).toBe("limit");
    expect(kind({ is_error: true, result: "x", api_error_status: 429 })).toBe("limit");
    expect(kind({ is_error: true, result: "Not logged in · Please run /login" })).toBe("signed-out");
    expect(kind({ is_error: false, result: "Hello" })).toBe("ai-failed");
    expect(kind({ structured_output: {}, modelUsage: { "claude-other": {} } })).toBe("ai-failed");
    expect(kind("")).toBe("ai-failed");
  });
});

describe("Gemini and Codex", () => {
  let dir: string;
  const path = process.env.PATH;
  const fake = (name: string, script: string) => {
    writeFileSync(join(dir, name), `#!${process.execPath}\nconst args = process.argv.slice(2);\n${script}`);
    chmodSync(join(dir, name), 0o755);
    vi.stubEnv("PATH", `${dir}${delimiter}${path}`);
  };
  const ask = (assistant: Assistant) =>
    assistant.ask({ system: "Sys", prompt: "ahoj ľščť", schema: { type: "object" }, signal: new AbortController().signal });
  const log = () => readFileSync(join(dir, "log"), "utf8").trim().split("\n");
  const noteDown = () => `require("fs").appendFileSync(${JSON.stringify(join(dir, "log"))}, args.join(" ") + "\\n");`;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "applyboard-"));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true });
  });

  /** Reads everything, says what it was given, and prints the lines. */
  const answering = (...lines: string[]) =>
    `{ let input = ""; process.stdin.on("data", (c) => (input += c)).on("end", () => { for (const line of [${lines.join(",")}]) console.log(JSON.stringify(line)); }); }`;

  it("Gemini is forbidden every tool, and only its own conversation is deleted", async () => {
    vi.stubEnv("GEMINI_API_KEY", "not-a-key");
    fake(
      "agy",
      `${noteDown()} if (args[0] !== "conversations") ${answering(
        `{ event: "init", conversation_id: "c-1" }`,
        `{ event: "step_update", step_update: { step_type: "tool", tool_name: "update_steps" } }`,
        `{ event: "result", result: { status: "SUCCESS", structured_output: { args, input, key: process.env.GEMINI_API_KEY ?? null } } }`,
      )}`,
    );
    const { args, input, key } = (await ask(agy.gemini)) as { args: string[]; input: string; key: null };
    const settings = JSON.parse(args[args.indexOf("--settings") + 1]) as { permissions: { allow: string[]; deny: string[] } };
    expect(args[args.indexOf("--model") + 1]).toBe("gemini-4-hydrogen-medium");
    expect(settings.permissions.allow).toEqual([]);
    for (const tool of ["read_file", "write_file", "command", "mcp", "read_url", "execute_url"]) {
      expect(settings.permissions.deny).toContain(`${tool}(*)`);
    }
    expect((JSON.parse(input) as { message: { content: string } }).message.content).toMatch(/^Sys\n[^]*ahoj ľščť$/);
    expect(key).toBeNull();
    expect(log().at(-1)).toBe("conversations clean --yes c-1");
  });

  it("Gemini is stopped as soon as it reaches for a tool", async () => {
    fake(
      "agy",
      `if (args[0] === "conversations") process.exit(); console.log(JSON.stringify({ event: "step_update", step_update: { step_type: "tool", tool_name: "run_command" } })); setInterval(() => {}, 1000);`,
    );
    await expect(ask(agy.gemini)).rejects.toThrow(/run_command/);
  });

  it("Codex runs with everything switched off that could do more than answer", async () => {
    vi.stubEnv("OPENAI_API_KEY", "not-a-key");
    const features = ["shell_tool", "unified_exec", "code_mode_host", "apps", "something_new"];
    fake(
      "codex",
      `if (args[0] === "features") console.log(${JSON.stringify(features.map((f) => `${f}   stable   true`).join("\n"))}); else ${answering(
        `{ type: "item.completed", item: { type: "error", message: "only a warning" } }`,
        `{ type: "item.completed", item: { type: "agent_message", text: JSON.stringify({ args, input, key: process.env.OPENAI_API_KEY ?? null, schema: require("fs").readFileSync(args[args.indexOf("--output-schema") + 1], "utf8") }) } }`,
        `{ type: "turn.completed" }`,
      )}`,
    );
    const answer = (await ask(codexCli.codex)) as { args: string[]; input: string; key: null; schema: string };
    const off = answer.args.filter((_, i) => answer.args[i - 1] === "--disable");
    // only what this version knows: it refuses to start over an unknown one
    expect(off).toEqual(["shell_tool", "unified_exec", "code_mode_host", "apps"]);
    expect(answer.args).toEqual(expect.arrayContaining(["--ignore-user-config", "--ephemeral", "read-only", "gpt-6-luna"]));
    expect(answer).toMatchObject({ input: "Sys\n\nahoj ľščť", key: null, schema: '{"type":"object"}' });
  });

  it("Codex isn't used when its way of running commands can't be switched off", () => {
    expect(() => codexCli.switchOff("shell_tool  stable  true\nrun_anything  stable  true")).toThrow(/can't switch off/);
  });

  it("tells whether they're signed in, and with what", () => {
    expect(codexCli.readStatus("Logged in using ChatGPT")).toBeNull();
    expect(codexCli.readStatus("Logged in using an API key - sk-***")).toBe("no-subscription");
    expect(codexCli.readStatus("Not logged in")).toBe("signed-out");
    expect(codexCli.readStatus("what?")).toBe("ai-failed");
    expect(agy.readStatus(null, "Signed in as someone@example.test (Google OAuth).")).toBeNull();
    expect(agy.readStatus({ code: 1 }, "Error: not signed in; run 'agy login' to sign in")).toBe("signed-out");
    expect(agy.readStatus({ code: "ENOENT" }, "")).toBe("ai-missing");
    expect(agy.readStatus(null, "Signed in with an API key")).toBe("no-subscription");
  });

  it("explains what went wrong", () => {
    const kind = (read: () => unknown) => {
      try {
        read();
      } catch (e) {
        return (e as AiError).kind;
      }
    };
    const turn = (message: string) => () => codexCli.readAnswer(JSON.stringify({ type: "turn.failed", error: { message } }));
    expect(kind(turn("You've hit your usage limit. Upgrade to Plus"))).toBe("limit");
    expect(kind(turn("The model is not supported"))).toBe("ai-failed");
    expect(kind(() => codexCli.readAnswer("", "Error: Not logged in. Run `codex login`"))).toBe("signed-out");
    const result = (error: string) => () =>
      agy.readAnswer(JSON.stringify({ event: "result", result: { status: "ERROR", error } }));
    expect(kind(result("RESOURCE_EXHAUSTED: quota exceeded"))).toBe("limit");
    expect(kind(result("authentication failed or timed out"))).toBe("signed-out");
    expect(kind(() => agy.readAnswer("", ""))).toBe("ai-failed");
  });

  it("are found where their installers put them on Windows, and sign in there", () => {
    const put = (...path: string[]) => {
      mkdirSync(join(dir, ...path.slice(0, -1)), { recursive: true });
      writeFileSync(join(dir, ...path), "");
      return join(dir, ...path);
    };
    const codex = put("Programs", "OpenAI", "Codex", "bin", "codex.exe");
    const gemini = put("agy", "bin", "agy.exe");
    expect(aiPath("codex", { Path: "", LOCALAPPDATA: dir }, "win32", dir)).toBe(codex);
    expect(aiPath("gemini", { Path: "", LOCALAPPDATA: dir }, "win32", dir)).toBe(gemini);
    expect(terminalCommand("codex", "C:\\x\\codex.exe", {}, "win32")?.args[0]).toContain('""C:\\x\\codex.exe" login"');
  });
});

describe("a search", () => {
  const site: Portal = {
    name: "Site",
    country: "sk",
    hosts: ["site.sk"],
    ad: /^\/job\/\d+/,
    searches: true,
    urls: () => ["https://site.sk/list"],
  };
  const other: Portal = { ...site, name: "Other", hosts: ["other.sk"], urls: () => ["https://other.sk/list"] };
  const closed: Portal = { ...site, name: "Closed", hosts: ["closed.sk"], urls: () => ["https://closed.sk/list"] };
  const broken: Portal = { ...site, name: "Broken", hosts: ["broken.sk"], urls: () => ["https://broken.sk/list"] };
  const czech: Portal = { ...site, name: "Czech", country: "cz" };

  const pages: Record<string, string> = {
    "https://site.sk/list": `<a href="/job/1">Tester Alfa</a><a href="/job/2">Tester Beta</a><a href="/job/3">Kuchár</a><a href="/job/4">QA gone</a>`,
    "https://site.sk/job/1": "<h1>Tester</h1> in Alfa",
    "https://site.sk/job/2": "<h1>Tester</h1> in Beta",
    "https://other.sk/list": `<a href="/job/9">Tester Alfa again</a>`,
    "https://other.sk/job/9": "<h1>Tester</h1> in Alfa",
    "https://closed.sk/robots.txt": "User-agent: *\nDisallow: /",
  };
  beforeEach(() => {
    vi.stubGlobal("fetch", async (url: string) => {
      if (url.startsWith("https://broken.sk")) throw new TypeError("fetch failed");
      // a made-up Response has no address of its own, a real one does
      return Object.defineProperty(new Response(pages[url] ?? "", { status: url in pages ? 200 : 404 }), "url", { value: url });
    });
  });
  afterEach(() => void vi.unstubAllGlobals());

  /** Answers like Claude would: every ad with "tester" or "QA" fits, and the cards repeat the ad's number. */
  const claude = () => {
    const asked: string[] = [];
    const ask = async ({ prompt, schema }: Ask) => {
      asked.push(prompt);
      const { properties } = schema as { properties: object };
      if ("towns" in properties) return plan;
      if ("fitting" in properties) {
        const lines = [...prompt.matchAll(/^(\d+) \[.*?\] (.*)$/gm)];
        return { fitting: [...lines.filter((m) => /tester|QA/i.test(m[2])).map((m) => Number(m[1])), 999] };
      }
      const ads = prompt.split("=== Ad ").slice(1);
      const company = (ad: string) => (ad.includes("Alfa") ? "Alfa s.r.o." : "Beta");
      return {
        offers: ads.map((ad, i) => ({
          number: i + 1,
          fits: true,
          company: company(ad),
          role: "Tester",
          location: " Trnava ",
          salary: "N/A",
          contact: "",
          summary: "S",
        })),
      };
    };
    return { ask, asked };
  };
  const run = async (patch: object = {}, portals = [site, other]) => {
    const events: SearchEvent[] = [];
    const { ask, asked } = claude();
    const request = { ai: "claude" as const, criteria, lang: "sk" as const, plan: null, skip: [], board: [], ...patch };
    await search(request, ask, new AbortController().signal, (e) => events.push(e), portals);
    const done = events.find((e) => e.type === "done");
    return { events, asked, done: done?.type === "done" ? done : null };
  };

  it("offers each job once, with its real address, and leaves out the ones that are gone", async () => {
    const { done, events } = await run();
    expect(done!.offers.map((o) => [o.company, o.url, o.source, o.location, o.salary])).toEqual([
      ["Alfa s.r.o.", "https://site.sk/job/1", "Site", "Trnava", ""],
      ["Beta", "https://site.sk/job/2", "Site", "Trnava", ""],
    ]);
    // not a tester, gone, and the same job on another site: not worth looking at again
    expect(done!.rejected.sort()).toEqual(["other.sk/job/9", "site.sk/job/3", "site.sk/job/4"]);
    expect(events.filter((e) => e.type === "phase").map((e) => e.phase)).toEqual(["plan", "portals", "choose", "details"]);
  });

  it("doesn't show the assistant the ads it should skip, nor ask again for a plan it has", async () => {
    const { done, asked } = await run({ plan, skip: ["site.sk/job/1", "site.sk/job/3", "site.sk/job/4", "other.sk/job/9"] });
    expect(done!.offers.map((o) => o.company)).toEqual(["Beta"]);
    expect(asked).toHaveLength(2);
    expect(asked[0]).not.toContain("Alfa");
    const nothing = await run({ plan, skip: [1, 2, 3, 4].map((n) => `site.sk/job/${n}`) }, [site]);
    expect(nothing.done!.offers).toEqual([]);
    expect(nothing.asked).toHaveLength(0);
  });

  it("leaves out ads older than two months, whoever found out the date", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 15, 10) });
    const list = [0, 1, 2, 3, 4].map((i) => `<a href="/job/2${i}">Tester ${i}</a>`).join("");
    vi.stubGlobal("fetch", async (url: string) => {
      const stated: Record<string, string> = { "20": "2026-10-14", "21": "2026-10-15", "22": "2021-12-26" };
      const id = url.match(/job\/(\d+)/)?.[1] ?? "";
      const body = url.endsWith("/list")
        ? list
        : id
          ? `<script>{"datePosted":"${stated[id] ?? ""}"}</script><h1>Tester</h1>`
          : "";
      return Object.defineProperty(new Response(body), "url", { value: url });
    });
    const ask = async ({ prompt, schema }: Ask) => {
      if ("fitting" in (schema as { properties: object }).properties) return { fitting: [1, 2, 3, 4, 5] };
      // the site is silent about these two: Claude read an old date on one and found none on the other
      const numbers = [...prompt.matchAll(/In the list: Tester (\d)/g)].map((m) => m[1]);
      const card = { fits: true, role: "Tester", location: "", salary: "", contact: "", summary: "" };
      const posted = (n: string) => (n === "3" ? "2026-09-01" : n === "1" ? "2020-01-01" : "");
      return { offers: numbers.map((n, i) => ({ ...card, number: i + 1, company: `Firma ${n}`, posted: posted(n) })) };
    };
    const events: SearchEvent[] = [];
    const request = { ai: "claude" as const, criteria, lang: "sk" as const, plan, skip: [], board: [] };
    await search(request, ask, new AbortController().signal, (e) => events.push(e), [site]);
    vi.useRealTimers();
    const last = events.at(-1);
    if (last?.type !== "done") throw new Error("not finished");
    expect(last.offers.map((o) => [o.company, o.posted])).toEqual([
      ["Firma 1", "2026-10-15"],
      ["Firma 4", null],
    ]);
    expect(last.rejected.sort()).toEqual(["site.sk/job/20", "site.sk/job/22", "site.sk/job/23"]);
  });

  it("leaves out a job that's on the board from somewhere else", async () => {
    const { done } = await run({ board: [{ company: "ALFA", role: "Tester (m/ž)" }] });
    expect(done!.offers.map((o) => o.company)).toEqual(["Beta"]);
  });

  it("keeps fitting offers over the limit for next time", async () => {
    const { done } = await run({ criteria: { ...criteria, limit: 1 } });
    expect(done!.offers).toHaveLength(1);
    expect(done!.rejected).not.toContain("site.sk/job/2");
  });

  it("goes on without the sites that fail, and says which", async () => {
    const { done } = await run({ plan }, [broken, closed, czech, site]);
    expect(done!.offers).toHaveLength(2);
    expect(Object.fromEntries(done!.portals.map((p) => [p.name, p.status]))).toEqual({
      Broken: "unavailable",
      Closed: "robots",
      Czech: "far",
      Site: "ok",
    });
    await expect(run({ plan }, [broken])).rejects.toMatchObject({ kind: "no-portals" });
    await expect(run({ plan }, [czech])).rejects.toMatchObject({ kind: "place-unknown" });
    await expect(run({ plan: { ...plan, placeKnown: false } })).rejects.toMatchObject({ kind: "place-unknown" });
  });
});

const all = (status: Assistant["status"]): Record<AiName, Assistant> => {
  const one = { status, ask: async () => ({}) };
  return { claude: one, gemini: one, codex: one };
};

describe("the helper in the desktop app", () => {
  const post = (path: string, body: object) =>
    new Request(`http://applyboard${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

  it("stops a search when told to, and is ready for the next one at once", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const signals: AbortSignal[] = [];
    const run: typeof search = (_request, _ask, signal) =>
      new Promise((_resolve, reject) => {
        signals.push(signal);
        // ending takes a moment, as it does for a real program
        signal.addEventListener("abort", () => setTimeout(() => reject(new Error("aborted")), 30));
      });
    const { handle, stop } = createHelper(
      run,
      all(async () => null),
    );
    await handle(post("/search", { criteria, id: "a" }));
    await vi.waitFor(() => expect(signals).toHaveLength(1));
    // another page can't stop it, nor start a second one
    await handle(post("/cancel", { id: "b" }));
    await handle(post("/cancel", {}));
    expect(signals[0].aborted).toBe(false);
    expect(await (await handle(post("/search", { criteria, id: "b" }))).text()).toContain("busy");

    await handle(post("/cancel", { id: "a" }));
    expect(signals[0].aborted).toBe(true);
    await handle(post("/search", { criteria, id: "c" }));
    await vi.waitFor(() => expect(signals).toHaveLength(2));
    stop();
    expect(signals[1].aborted).toBe(true);
  });

  it("stops a search that's still waiting for the last one to end, and lets its page go", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const started: unknown[] = [];
    const run: typeof search = (request, _ask, signal) =>
      new Promise((_resolve, reject) => {
        started.push(request.criteria.position);
        signal.addEventListener("abort", () => setTimeout(() => reject(new Error("aborted")), 50));
      });
    const { handle, stop } = createHelper(
      run,
      all(async () => null),
    );
    const begin = (id: string) => handle(post("/search", { criteria: { ...criteria, position: id }, id }));
    const first = (await begin("a")).text();
    await vi.waitFor(() => expect(started).toEqual(["a"]));
    await handle(post("/cancel", { id: "a" }));
    const second = (await begin("b")).text();
    await handle(post("/cancel", { id: "b" }));
    expect(await Promise.all([first, second])).toEqual(["", ""]);
    expect(started).toEqual(["a"]);
    // out of several waiting at once only one gets its turn
    void begin("c");
    await vi.waitFor(() => expect(started).toEqual(["a", "c"]));
    stop();
    const [d, e] = [await begin("d"), (await begin("e")).text()];
    expect(await e).toContain("busy");
    expect(started).toEqual(["a", "c", "d"]);
    stop();
    expect(await d.text()).toBe("");
  });

  it("uses the assistant that was chosen, and Claude when it doesn't know the name", async () => {
    const asked: string[] = [];
    const one = (name: string): Assistant => ({
      status: async () => (asked.push(name), name === "codex" ? "signed-out" : null),
      ask: async () => name,
    });
    const login = vi.fn(async () => true);
    const run: typeof search = async (_request, ask) => void asked.push(`search ${await ask({} as Ask)}`);
    const { handle } = createHelper(run, { claude: one("claude"), gemini: one("gemini"), codex: one("codex") }, login);
    const get = async (path: string) => (await handle(new Request(`http://applyboard${path}`))).json();
    expect(await get("/ai?name=codex")).toMatchObject({ problem: "signed-out" });
    expect(await get("/ai?name=gemini")).toMatchObject({ problem: null });
    await (await handle(post("/search", { criteria, ai: "gemini" }))).text();
    await (await handle(post("/search", { criteria, ai: "../../bin/sh" }))).text();
    expect(asked).toEqual(["codex", "gemini", "gemini", "search gemini", "claude", "search claude"]);
    await handle(post("/login?name=codex", {}));
    expect(login).toHaveBeenCalledWith("codex");
  });
});

describe("the service", () => {
  let server: Server;
  const done: SearchEvent = { type: "done", offers: [], rejected: [], plan, portals: [] };
  const listen = async (run: typeof search, status: Assistant["status"] = async () => null) => {
    const service = createService(run, all(status));
    server = createServer((req, res) => void service(req, res));
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    return (server.address() as AddressInfo).port;
  };
  afterEach(() => {
    server.closeAllConnections();
    server.close();
  });

  const send = (port: number, headers: Record<string, string> = {}, body: unknown = { criteria }, path = "/search") =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const own = { host: `localhost:${port}`, [HELPER_HEADER]: "1", "content-type": "application/json", ...headers };
      const req = request({ port, host: "127.0.0.1", path, method: path === "/search" ? "POST" : "GET", headers: own }, (res) => {
        let text = "";
        res.on("data", (c) => (text += c)).on("end", () => resolve({ status: res.statusCode!, text }));
      });
      req.on("error", reject).end(path === "/search" ? JSON.stringify(body) : undefined);
    });

  it("answers the app and refuses everybody else", async () => {
    const run = vi.fn<typeof search>(async (_request, _ask, _signal, onEvent) => onEvent(done));
    const port = await listen(run);
    const own = `http://localhost:${port}`;
    expect(JSON.parse((await send(port, {}, null, "/status")).text)).toEqual({ helper: "applyboard" });
    expect(JSON.parse((await send(port, { origin: own })).text)).toMatchObject({ type: "done" });
    expect(run).toHaveBeenCalledTimes(1);

    expect((await send(port, { origin: "https://evil.example" })).status).toBe(403);
    expect((await send(port, { origin: "http://localhost:1" })).status).toBe(403);
    expect((await send(port, { host: "evil.example" })).status).toBe(403);
    expect((await send(port, { [HELPER_HEADER]: "" })).status).toBe(403);
    expect((await send(port, { "content-type": "text/plain" })).status).toBe(400);
    expect((await send(port, {}, { criteria: { position: "" } })).status).toBe(400);
    expect((await send(port, {}, null, "/elsewhere")).status).toBe(404);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("runs one search at a time and stops it when the page goes away", async () => {
    let stopped = false;
    const started = vi.fn();
    const port = await listen(
      (_request, _ask, signal) =>
        new Promise((_resolve, reject) => {
          started();
          signal.addEventListener("abort", () => {
            stopped = true;
            reject(new Error("aborted"));
          });
        }),
    );
    const first = request({
      port,
      host: "127.0.0.1",
      path: "/search",
      method: "POST",
      headers: { host: `localhost:${port}`, [HELPER_HEADER]: "1", "content-type": "application/json" },
    });
    first.on("error", () => {});
    first.end(JSON.stringify({ criteria }));
    await vi.waitFor(() => expect(started).toHaveBeenCalled());
    expect(JSON.parse((await send(port)).text)).toEqual({ type: "error", error: "busy" });
    first.destroy();
    await vi.waitFor(() => expect(stopped).toBe(true));
  });

  it("passes on why a search can't run", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const run = vi.fn<typeof search>();
    const port = await listen(run, async () => "signed-out");
    expect(JSON.parse((await send(port)).text)).toEqual({ type: "error", error: "signed-out" });
    expect(run).not.toHaveBeenCalled();
    // and the next one isn't told that a search is running
    expect(JSON.parse((await send(port)).text)).toEqual({ type: "error", error: "signed-out" });
    vi.restoreAllMocks();
  });
});
