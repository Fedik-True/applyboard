import { cs } from "./cs";
import { de } from "./de";
import { en, type Messages } from "./en";
import { sk } from "./sk";

/** Language codes as browsers use them; the label on the switch is what people here expect to see. */
export const LANGS = ["sk", "cs", "de", "en"] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_LABEL: Record<Lang, string> = { sk: "SK", cs: "CZ", de: "DE", en: "EN" };
export const MESSAGES: Record<Lang, Messages> = { sk, cs, de, en };

export const LANG_KEY = "applyboard:lang";

const isLang = (value: unknown): value is Lang => LANGS.includes(value as Lang);

/** The language chosen last time, else the first browser language we speak, else English. */
export function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (isLang(saved)) return saved;
  } catch {
    /* storage blocked: go by the browser's languages */
  }
  return navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find(isLang) ?? "en";
}
