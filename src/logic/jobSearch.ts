import { isExample } from "../demo";
import type { AiName } from "./ai";
import type { Lang } from "../i18n/languages";
import type { Messages } from "../i18n/en";
import type { Application, Day, Draft } from "../types";
import { fold } from "./board";
import { formatDay } from "./dates";
import { MAX } from "./io";

/*
 * What the browser and the local helper (server/jobs) say to each other, and everything about offers
 * that needs neither of them: recognising the same ad twice, and turning an offer into a card.
 */

/** Sent with every request to the helper; a page from elsewhere can't add it without asking first. */
export const HELPER_HEADER = "x-applyboard";

export const DISTANCES = [0, 10, 20, 30, 50, 75, 100] as const;
export const LIMITS = [5, 10, 15, 25] as const;

/** What the user is looking for, as filled in the form. */
export interface Criteria {
  position: string;
  /** May be empty when only remote work is wanted. */
  location: string;
  /** Kilometres around the location. */
  distance: number;
  remote: boolean;
  /** Anything else, in the user's own words: "no agencies, from 1500 €". */
  wishes: string;
  /** At most this many new offers per search. */
  limit: number;
}

export interface Town {
  name: string;
  /** The Slovak or Czech region, "Trnavský kraj". */
  region: string;
}

/** The criteria translated into something job sites understand. Kept, so a refresh doesn't pay for it again. */
export interface Plan {
  placeKnown: boolean;
  /** A whole country, or no place at all ("other": both countries). */
  anywhere: boolean;
  centerCountry: "sk" | "cz" | "other";
  /** What to type into the search box, by the language of the site. */
  terms: { sk: string[]; cz: string[] };
  /** Beginnings of words that a fitting job title contains, without accents. */
  titleWords: string[];
  /** The place itself first, then the larger towns within the distance. */
  towns: { sk: Town[]; cz: Town[] };
}

export interface Offer {
  company: string;
  role: string;
  location: string;
  salary: string;
  contact: string;
  summary: string;
  url: string;
  /** The job site it was found on. */
  source: string;
  /** When the ad was published; null when the site doesn't say. */
  posted: Day | null;
}

/** "robots": the site doesn't want to be read by programs. "far": no place in that country is near enough. */
export type PortalStatus = "ok" | "unavailable" | "robots" | "far";

export interface PortalReport {
  name: string;
  status: PortalStatus;
  /** Ads read from the site, before anyone judged them. */
  ads: number;
}

export type SearchPhase = "plan" | "portals" | "choose" | "details";

export const SEARCH_ERRORS = [
  "busy",
  "ai-missing",
  "signed-out",
  "no-subscription",
  "limit",
  "ai-failed",
  "place-unknown",
  "no-portals",
  "connection",
] as const;
export type SearchError = (typeof SEARCH_ERRORS)[number];

export type SearchEvent =
  | { type: "phase"; phase: SearchPhase; portals?: number; ads?: number }
  | { type: "portal"; report: PortalReport }
  | { type: "done"; offers: Offer[]; rejected: string[]; plan: Plan; portals: PortalReport[] }
  | { type: "error"; error: SearchError };

export interface SearchRequest {
  ai: AiName;
  criteria: Criteria;
  lang: Lang;
  plan: Plan | null;
  /** Ads to leave out, as offerKey writes them. */
  skip: string[];
  /** What's on the board, to leave out the same job advertised elsewhere. */
  board: { company: string; role: string }[];
}

// ------------------------------------------------------------------ the same ad, seen twice

const TRACKING = /^(utm_|rps$|searchid$|search_id$|usefilter$|originjobaduuid$|impressionid$|gclid$|fbclid$|ref$|source$)/i;

/** The address without the parts that differ on every visit. */
export function cleanUrl(url: string): string {
  const u = new URL(url);
  for (const name of [...u.searchParams.keys()]) if (TRACKING.test(name)) u.searchParams.delete(name);
  u.hash = "";
  return u.href;
}

/** Two addresses with the same key are the same ad. Not an address at all: empty. */
export function offerKey(url: string): string {
  try {
    const u = new URL(cleanUrl(url));
    u.searchParams.sort();
    return (u.host.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search).toLowerCase();
  } catch {
    return "";
  }
}

const LEGAL_FORM =
  /\b(spol|s\s*r\s*o|a\s*s|k\s*s|v\s*o\s*s|z\s*s|o\s*z|se|gmbh|ltd|inc|ag|sk|cz|slovakia|slovensko|czech republic|cesko)\b/g;
const plain = (text: string) =>
  fold(text)
    .replace(/[^\p{L}\p{N}+#]+/gu, " ")
    .trim();

/** "ESET, spol. s r.o." and "Eset" are one company. */
export function companyName(company: string): string {
  const name = plain(company);
  // a company called just "SE" or "AG" keeps its name
  return name.replace(LEGAL_FORM, " ").replace(/\s+/g, " ").trim() || name;
}

/** The words of a job title, without "(m/ž)" and the second gender: "tester/testerka", "účtovník/čka". */
function roleWords(role: string): Set<string> {
  const words = plain(role.replace(/\([^)]*\)/g, " ")).split(" ");
  return new Set(words.filter((w) => w.length > 1 || /[+#\d]/.test(w)));
}

export function sameJob(a: { company: string; role: string }, b: { company: string; role: string }): boolean {
  if (!companyName(a.company) || companyName(a.company) !== companyName(b.company)) return false;
  const [x, y] = [roleWords(a.role), roleWords(b.role)];
  const shared = [...x].filter((w) => y.has(w)).length;
  const all = new Set([...x, ...y]).size;
  // "Senior tester" isn't "Tester", but one different word in a long title is the same job reworded
  return all > 0 && shared / all >= 0.8;
}

/** Offers that aren't on the board in any column yet, each of them once. */
export function newOffers(offers: Offer[], apps: Application[]): Offer[] {
  const keys = new Set(apps.map((a) => offerKey(a.url)).filter(Boolean));
  const result: Offer[] = [];
  for (const offer of offers) {
    const key = offerKey(offer.url);
    if (!key || keys.has(key)) continue;
    if (apps.some((a) => !isExample(a) && sameJob(a, offer)) || result.some((o) => sameJob(o, offer))) continue;
    keys.add(key);
    result.push(offer);
  }
  return result;
}

export function toDraft(offer: Offer, t: Messages): Draft {
  const published = offer.posted ? t.jobSearch.published(formatDay(offer.posted)) : t.jobSearch.publishedUnknown;
  return {
    stage: "wishlist",
    company: offer.company.slice(0, MAX.company),
    role: offer.role.slice(0, MAX.role),
    location: offer.location.slice(0, MAX.location),
    salary: offer.salary.slice(0, MAX.salary),
    contact: offer.contact.slice(0, MAX.contact),
    source: offer.source.slice(0, MAX.source),
    url: cleanUrl(offer.url).slice(0, MAX.url),
    notes: `${offer.summary}\n\n${published}`.trim().slice(0, MAX.notes),
  };
}

// ------------------------------------------------------------------ what's remembered between searches

export const SEARCH_KEY = "applyboard:jobsearch";
/** Enough for months of refreshing; the oldest go first. */
const MAX_SKIP = 4000;

export interface SavedSearch {
  criteria: Criteria;
  plan: Plan | null;
  /** Ads already offered or turned down, so a refresh only looks at new ones. */
  skip: string[];
  last: { at: string; added: number; portals: PortalReport[] } | null;
}

export const EMPTY_CRITERIA: Criteria = { position: "", location: "", distance: 30, remote: false, wishes: "", limit: 15 };

/** Anything from outside, storage or a request, brought into shape; null when there's nothing to search for. */
export function readCriteria(value: unknown): Criteria | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.trim().slice(0, max) : "");
  const criteria: Criteria = {
    position: text(v.position, 200),
    location: text(v.location, 200),
    distance: DISTANCES.find((d) => d === v.distance) ?? EMPTY_CRITERIA.distance,
    remote: v.remote === true,
    wishes: text(v.wishes, 500),
    limit: LIMITS.find((l) => l === v.limit) ?? EMPTY_CRITERIA.limit,
  };
  return criteria.position && (criteria.location || criteria.remote) ? criteria : null;
}

export function readPlan(value: unknown): Plan | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Plan;
  const texts = (x: unknown, max: number) =>
    Array.isArray(x)
      ? x
          .filter((s): s is string => typeof s === "string" && s.trim() !== "")
          .map((s) => s.trim().slice(0, 80))
          .slice(0, max)
      : [];
  const towns = (x: unknown): Town[] =>
    Array.isArray(x)
      ? x
          .filter((t): t is Town => typeof t?.name === "string" && t.name.trim() !== "" && typeof t?.region === "string")
          .map((t) => ({ name: t.name.trim().slice(0, 80), region: t.region.trim().slice(0, 80) }))
          .slice(0, 5)
      : [];
  const plan: Plan = {
    placeKnown: v.placeKnown === true,
    anywhere: v.anywhere === true,
    centerCountry: v.centerCountry === "sk" || v.centerCountry === "cz" ? v.centerCountry : "other",
    terms: { sk: texts(v.terms?.sk, 3), cz: texts(v.terms?.cz, 3) },
    titleWords: texts(v.titleWords, 25).map(fold),
    towns: { sk: towns(v.towns?.sk), cz: towns(v.towns?.cz) },
  };
  return plan.terms.sk.length && plan.terms.cz.length && plan.titleWords.length ? plan : null;
}

/** Where the search of an account is kept on this device; without an account it's the key alone. */
export const searchKey = (account: string | null) => (account ? `${SEARCH_KEY}:${account}` : SEARCH_KEY);

export function loadSearch(key = SEARCH_KEY): SavedSearch | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null") as Partial<SavedSearch> | null;
    const criteria = readCriteria(saved?.criteria);
    if (!saved || !criteria) return null;
    const last = saved.last;
    return {
      criteria,
      plan: readPlan(saved.plan),
      skip: Array.isArray(saved.skip) ? saved.skip.filter((s) => typeof s === "string") : [],
      last:
        last && typeof last.at === "string" && typeof last.added === "number" && !Number.isNaN(Date.parse(last.at))
          ? { at: last.at, added: last.added, portals: Array.isArray(last.portals) ? last.portals : [] }
          : null,
    };
  } catch {
    return null; // storage blocked, or somebody else's data under our key
  }
}

export function saveSearch(search: SavedSearch, key = SEARCH_KEY): SavedSearch {
  const kept = { ...search, skip: search.skip.slice(-MAX_SKIP) };
  try {
    localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    /* storage full or blocked: the search works, it just won't be remembered */
  }
  return kept;
}
