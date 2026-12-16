import { recall, remember } from "./remember";

/*
 * The three assistants a job search can use. Each is a program of its own on the user's computer, signed
 * in with the user's own account; the app only knows how to install it, sign in and start it.
 */

export const AIS = ["claude", "gemini", "codex"] as const;
export type AiName = (typeof AIS)[number];

export interface AiInfo {
  name: string;
  /** The program that has to be installed. */
  program: string;
  /** What one signs in with. */
  account: string;
  model: string;
  /** A free account is enough, though its limits are low. */
  free: boolean;
  login: string;
  install: { windows: string; other: string };
}

export const AI: Record<AiName, AiInfo> = {
  claude: {
    name: "Claude",
    program: "Claude Code",
    account: "Claude",
    model: "Claude Sonnet 5.5",
    free: false,
    login: "claude auth login",
    install: {
      windows: "irm https://claude.ai/install.ps1 | iex",
      other: "curl -fsSL https://claude.ai/install.sh | bash",
    },
  },
  gemini: {
    name: "Gemini",
    program: "Antigravity CLI (agy)",
    account: "Google",
    model: "Gemini 4 Hydrogen",
    free: true,
    login: "agy login",
    install: {
      windows: "irm https://antigravity.google/cli/install.ps1 | iex",
      other: "curl -fsSL https://antigravity.google/cli/install.sh | bash",
    },
  },
  codex: {
    name: "Codex",
    program: "Codex CLI",
    account: "ChatGPT",
    model: "GPT-6 Luna",
    free: true,
    login: "codex login",
    install: {
      windows: 'powershell -ExecutionPolicy ByPass -c "irm https://chatgpt.com/codex/install.ps1 | iex"',
      other: "curl -fsSL https://chatgpt.com/codex/install.sh | sh",
    },
  },
};

export const readAi = (value: unknown): AiName => AIS.find((ai) => ai === value) ?? "claude";

/** Kept per device and not in the account: each computer has its own programs and sign-ins. */
const KEY = "applyboard:ai";

export const loadAi = (): AiName => readAi(recall(KEY));
export const saveAi = (ai: AiName) => remember(KEY, ai);
