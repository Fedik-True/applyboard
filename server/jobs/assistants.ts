import type { AiName } from "../../src/logic/ai";
import type { Assistant } from "./ask";
import { claude } from "./claude";
import { codex } from "./codex";
import { gemini } from "./gemini";

export const ASSISTANTS: Record<AiName, Assistant> = { claude, gemini, codex };
