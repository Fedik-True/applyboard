import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { AI, type AiName } from "../../src/logic/ai";

/*
 * Finding the assistants' programs and opening a terminal to sign in to them. An app started from a menu or a desktop
 * icon often gets a shorter PATH than a terminal does, so the usual places are tried too.
 */

type Env = NodeJS.ProcessEnv;

interface Program {
  command: string;
  /** Where the official installer puts it on Windows: in the home folder or under %LOCALAPPDATA%. */
  windows: { home?: string[]; local?: string[] };
  /** Where npm keeps the program itself, next to a script that can't be started directly. */
  npm?: string[];
}

const PROGRAMS: Record<AiName, Program> = {
  claude: {
    command: "claude",
    windows: { home: [".local", "bin"] },
    npm: ["node_modules", "@anthropic-ai", "claude-code", "bin", "claude.exe"],
  },
  gemini: { command: "agy", windows: { local: ["agy", "bin"] } },
  codex: { command: "codex", windows: { local: ["Programs", "OpenAI", "Codex", "bin"] } },
};

export function aiPath(ai: AiName, env: Env = process.env, platform = process.platform, home = homedir()): string | null {
  const { command, windows, npm } = PROGRAMS[ai];
  const folders = (env.PATH ?? env.Path ?? "").split(platform === process.platform ? delimiter : ";").filter(Boolean);
  if (platform !== "win32") {
    const usual = [join(home, ".local/bin"), join(home, ".claude/local"), "/usr/local/bin", "/opt/homebrew/bin"];
    return [...folders, ...usual].map((folder) => join(folder, command)).find((path) => existsSync(path)) ?? null;
  }
  if (env.APPDATA) folders.push(join(env.APPDATA, "npm"));
  if (windows.home) folders.unshift(join(home, ...windows.home));
  if (windows.local && env.LOCALAPPDATA) folders.unshift(join(env.LOCALAPPDATA, ...windows.local));
  return (
    folders
      .flatMap((folder) => [join(folder, `${command}.exe`), ...(npm ? [join(folder, ...npm)] : [])])
      .find((path) => existsSync(path)) ?? null
  );
}

/** Without API keys and other providers in the environment, so that it's always the user's own sign-in that's used. */
export function cleanEnv(env: Env = process.env): Env {
  const keep = ["CLAUDE_CONFIG_DIR", "CLAUDE_CODE_OAUTH_TOKEN", "CODEX_HOME"];
  const clean = Object.fromEntries(
    Object.entries(env).filter(
      ([name]) => keep.includes(name) || !/^(ANTHROPIC|CLAUDE|OPENAI|CODEX|GEMINI|GOOGLE|AGY|ELECTRON_RUN)/.test(name),
    ),
  );
  // an AppImage points programs to the libraries it carries, and other programs may not work with those
  const own = env.APPDIR;
  if (own) {
    for (const name of ["LD_LIBRARY_PATH", "PATH", "XDG_DATA_DIRS", "GSETTINGS_SCHEMA_DIR"]) {
      const rest = clean[name]?.split(delimiter).filter((part) => part && !part.startsWith(own));
      if (rest?.length) clean[name] = rest.join(delimiter);
      else delete clean[name];
    }
  }
  return clean;
}

/** Linux has no one terminal; each of these takes the command in its own way. */
const TERMINALS: [string, string[]][] = [
  ["xdg-terminal-exec", []],
  ["kitty", []],
  ["ghostty", ["-e"]],
  ["alacritty", ["-e"]],
  ["foot", []],
  ["wezterm", ["start", "--"]],
  ["konsole", ["-e"]],
  ["ptyxis", ["--"]],
  ["gnome-terminal", ["--"]],
  ["xfce4-terminal", ["-x"]],
  ["x-terminal-emulator", ["-e"]],
  ["xterm", ["-e"]],
];

// the window stays open when something went wrong, so that it can be read
const LOGIN = `"$0" "$@" || read -r _`;

export function terminalCommand(
  ai: AiName,
  program: string,
  env: Env = process.env,
  platform = process.platform,
): { file: string; args: string[]; verbatim: boolean } | null {
  // "claude auth login" without the name of the program
  const login = AI[ai].login.split(" ").slice(1);
  if (platform === "win32") {
    return {
      file: "cmd.exe",
      args: [`/d /s /c "start "${AI[ai].name}" cmd.exe /d /s /k ""${program}" ${login.join(" ")}""`],
      verbatim: true,
    };
  }
  if (platform !== "linux") return null;
  const folders = (env.PATH ?? "").split(delimiter);
  const found = TERMINALS.find(([name]) => folders.some((folder) => existsSync(join(folder, name))));
  return found ? { file: found[0], args: [...found[1], "sh", "-c", LOGIN, program, ...login], verbatim: false } : null;
}

/** False when there's no telling how to open one here; then the app shows the command to copy. */
export function openLogin(ai: AiName): Promise<boolean> {
  const env = cleanEnv();
  const program = aiPath(ai);
  const command = program && terminalCommand(ai, program, env);
  if (!command) return Promise.resolve(false);
  return new Promise((resolve) => {
    const child = spawn(command.file, command.args, {
      env,
      cwd: tmpdir(),
      detached: true,
      stdio: "ignore",
      windowsVerbatimArguments: command.verbatim,
    });
    child.on("error", () => resolve(false));
    child.on("spawn", () => {
      child.unref();
      resolve(true);
    });
  });
}
