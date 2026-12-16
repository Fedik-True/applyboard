import { describe, expect, it } from "vitest";
import { demoApps, refreshExamples, translateExample } from "../src/demo";
import { EXAMPLE_TEXTS } from "../src/i18n/examples";
import { initialLang, LANG_KEY, LANGS, MESSAGES } from "../src/i18n/languages";
import { AI } from "../src/logic/ai";
import { addDays } from "../src/logic/dates";

const NOW = "2026-12-10";

/** Every text as "path: value"; functions are called with a few numbers so their results count too. */
function flatten(value: unknown, path = ""): [string, string][] {
  // these are told which assistant it's about
  if (typeof value === "function" && /^\.(ai|jobSearch)\.(?!upTo|ofPortals|last|added|sites|found|published)/.test(path))
    return [1, 3, 9].map((n) => [`${path}(${n})`, String(value(AI.codex, n))]);
  if (typeof value === "function") return [1, 3, 9].map((n) => [`${path}(${n})`, String(value(n, n, n))]);
  if (value && typeof value === "object") return Object.entries(value).flatMap(([k, v]) => flatten(v, `${path}.${k}`));
  return [[path, String(value)]];
}

describe("translations", () => {
  it.each(LANGS)("%s has no empty or broken text", (lang) => {
    for (const [path, text] of flatten(MESSAGES[lang])) {
      expect(text.trim(), path).not.toBe("");
      expect(text, path).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it.each(["sk", "cs", "de"] as const)("%s is translated, not copied from English", (lang) => {
    const english = new Map(flatten(MESSAGES.en));
    const same = flatten(MESSAGES[lang]).filter(([path, text]) => english.get(path) === text && /[a-z]{3}/i.test(text));
    // words that really are the same: month names, "Status", names of job sites
    const allowed = /^\.(date\.months|editor\.sources|app\.board|csv\.link|menu\.ok)/;
    expect(same.filter(([path]) => !allowed.test(path))).toEqual([]);
  });

  it("uses the right plural forms", () => {
    const { sk, cs, de, en } = MESSAGES;
    expect([1, 3, 5, 0].map((n) => sk.column.cards(n))).toEqual(["1 karta", "3 karty", "5 kariet", "0 kariet"]);
    expect([1, 3, 5].map((n) => cs.stats.applications(n))).toEqual(["1 přihláška", "3 přihlášky", "5 přihlášek"]);
    expect([1, 3].map((n) => de.column.cards(n))).toEqual(["1 Karte", "3 Karten"]);
    expect([1, 13, 14, 35].map((n) => sk.date.duration(n))).toEqual(["1 deň", "13 dní", "2 týždne", "5 týždňov"]);
    expect([0, 1, 5, 30].map((n) => en.date.ago(n))).toEqual(["today", "yesterday", "5 days ago", "4 weeks ago"]);
    expect([0, 1, 5, 30].map((n) => sk.date.ago(n))).toEqual(["dnes", "včera", "pred 5 dňami", "pred 4 týždňami"]);
  });

  it("starts in the saved language, then the browser's, then English", () => {
    const browser = (...languages: string[]) =>
      Object.defineProperty(navigator, "languages", { value: languages, configurable: true });
    const original = navigator.languages;
    browser("fr-FR", "cs-CZ", "en");
    expect(initialLang()).toBe("cs");
    browser("fr-FR");
    expect(initialLang()).toBe("en");
    localStorage.setItem(LANG_KEY, "de");
    expect(initialLang()).toBe("de");
    localStorage.setItem(LANG_KEY, "klingon");
    expect(initialLang()).toBe("en");
    browser(...original);
  });
});

describe("the examples in other languages", () => {
  it("have a translation for every text that needs one", () => {
    const apps = demoApps(NOW, "en");
    const texts = apps.flatMap((a) => [a.role, a.notes, a.nextStep?.what ?? "", a.source, a.contact]).filter(Boolean);
    // names of people, places and job sites stay
    const names = ["LinkedIn", "Profesia.sk", "StartupJobs", "Tomáš Lukáč, CTO", "Petra Hudáková, HR"];
    expect(texts.filter((x) => !EXAMPLE_TEXTS[x] && !names.includes(x))).toEqual([]);
  });

  it("switch back and forth without losing anything", () => {
    const english = demoApps(NOW, "en");
    const there = english.map((a) => translateExample(a, "de"));
    expect(there).toEqual(demoApps(NOW, "de"));
    expect(there.map((a) => translateExample(a, "sk")).map((a) => translateExample(a, "en"))).toEqual(english);
  });

  it("leave alone what the user wrote", () => {
    const [example] = demoApps(NOW, "en");
    const edited = { ...example, notes: "My own note", nextStep: { what: "Call Tomáš", date: NOW } };
    expect(translateExample(edited, "sk")).toMatchObject({
      notes: "My own note",
      nextStep: { what: "Call Tomáš" },
      role: "Junior Python vývojár",
    });
    const own = { ...example, id: "mine" };
    expect(translateExample(own, "sk")).toBe(own);
  });

  it("move along with the calendar", () => {
    const later = addDays(NOW, 40);
    expect(refreshExamples(demoApps(NOW, "en"), later)).toEqual(demoApps(later, "en"));
    const own = { ...demoApps(NOW, "en")[0], id: "mine" };
    expect(refreshExamples([own], later)).toEqual([own]);
  });
});
