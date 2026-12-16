import { addDays, formatDay, isDay, today } from "../../src/logic/dates";
import {
  cleanUrl,
  offerKey,
  readPlan,
  sameJob,
  type Criteria,
  type Offer,
  type Plan,
  type PortalReport,
  type SearchEvent,
  type SearchRequest,
} from "../../src/logic/jobSearch";
import type { Day } from "../../src/types";
import { AiError, type AskAi } from "./ask";
import { readDetail, readPosted, type Ad } from "./html";
import { PORTALS, queryFor, type Portal } from "./portals";
import {
  CHOICE_SCHEMA,
  CHOICE_SYSTEM,
  choicePrompt,
  DETAIL_SCHEMA,
  detailPrompt,
  detailSystem,
  PLAN_SCHEMA,
  PLAN_SYSTEM,
  planPrompt,
  type DetailAnswer,
} from "./prompts";
import { Forbidden, Reader, readPortals, titleFits, type PortalAds } from "./reader";

/*
 * One search from start to finish. Code reads the job sites and the assistant only judges what was read, so
 * every link on a card is an address that really was on a job site, never one it made up.
 */

/** Ads of one site shown to the assistant; fitting titles go first, so what's cut off is the least likely. */
const PER_PORTAL = 45;
/** Read a few more than wanted: some turn out to be closed or to want something else. */
const SPARE = 5;
/** Two months. Sites keep ads up for years, and an old one is rarely still open. */
const MAX_AGE = 61;
const DETAILS_AT_ONCE = 6;
const GROUP = 7;

interface Candidate extends Ad {
  source: string;
  key: string;
}

export function candidates(found: PortalAds[], plan: Plan, criteria: Criteria, skip: Set<string>): Candidate[] {
  const seen = new Set(skip);
  const bySite = found.map(({ portal, ads }) => {
    const fitting = ads.filter((ad) => titleFits(ad, plan));
    // a site that searches by itself may know synonyms we don't; in a country too far away only remote jobs matter
    const near = queryFor(portal.country, { ...criteria, remote: false }, plan) !== null;
    const rest = portal.searches && near ? ads.filter((ad) => !fitting.includes(ad)) : [];
    return [...fitting, ...rest]
      .map((ad) => ({ ...ad, source: portal.name, key: offerKey(ad.url) }))
      .filter((ad) => ad.key && !seen.has(ad.key) && seen.add(ad.key))
      .slice(0, PER_PORTAL);
  });
  // a little from every site in turn: in a long list the beginning gets the most attention
  return Array.from({ length: PER_PORTAL }, (_, i) => bySite.flatMap((ads) => ads.slice(i, i + 1))).flat();
}

interface Detail {
  detail: string;
  posted: Day | null;
}

/** The page of each ad; null when the ad is gone. One that can't be opened right now stays, without details. */
async function readDetails(ads: Candidate[], reader: Reader): Promise<(Detail | null)[]> {
  const details: (Detail | null)[] = ads.map(() => ({ detail: "", posted: null }));
  const queue = ads.map((ad, i) => ({ ad, i }));
  const work = async () => {
    for (let next = queue.shift(); next; next = queue.shift()) {
      try {
        const page = await reader.page(next.ad.url);
        if (page.status === 404 || page.status === 410) details[next.i] = null;
        else if (page.status < 400) details[next.i] = { detail: readDetail(page.text), posted: readPosted(page.text) };
      } catch (e) {
        if (!(e instanceof Forbidden)) console.warn(`[jobs] ${next.ad.url}: ${(e as Error).message}`);
      }
    }
  };
  await Promise.all(Array.from({ length: DETAILS_AT_ONCE }, work));
  return details;
}

const clean = (value: unknown, unknown = "") =>
  (typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "").replace(/^(n\/a|null|-|–)$/i, "") || unknown;

export async function search(
  { ai, criteria, lang, plan: known, skip, board }: SearchRequest,
  ask: AskAi,
  signal: AbortSignal,
  onEvent: (event: SearchEvent) => void,
  portals: Portal[] = PORTALS,
): Promise<void> {
  let plan = known;
  if (!plan) {
    onEvent({ type: "phase", phase: "plan" });
    plan = readPlan(await ask({ system: PLAN_SYSTEM, prompt: planPrompt(criteria), schema: PLAN_SCHEMA, signal }));
    if (!plan) throw new AiError("ai-failed", "unusable plan");
  }
  if (criteria.location && !plan.placeKnown) throw new AiError("place-unknown");

  onEvent({ type: "phase", phase: "portals", portals: portals.length });
  const reports: PortalReport[] = [];
  const reader = new Reader(signal, ai);
  const found = await readPortals(
    criteria,
    plan,
    reader,
    (report) => {
      reports.push(report);
      onEvent({ type: "portal", report });
    },
    portals,
  );
  signal.throwIfAborted();
  if (reports.every((r) => r.status === "far")) throw new AiError("place-unknown", "nothing near enough");
  if (!found.length) throw new AiError("no-portals");

  const ads = candidates(found, plan, criteria, new Set(skip));
  const done = (offers: Offer[], rejected: string[]) => onEvent({ type: "done", offers, rejected, plan, portals: reports });
  if (!ads.length) return done([], []);

  onEvent({ type: "phase", phase: "choose", ads: ads.length });
  const choice = (await ask({
    system: CHOICE_SYSTEM,
    prompt: choicePrompt(criteria, ads, formatDay(today())),
    schema: CHOICE_SCHEMA,
    signal,
  })) as {
    fitting: number[];
  };
  const fitting = [...new Set(choice.fitting)].map((n) => ads[n - 1]).filter((ad) => ad !== undefined);
  const rejected = new Set(ads.filter((ad) => !fitting.includes(ad)).map((ad) => ad.key));
  // the ones beyond the limit are in neither list, so the next refresh offers them
  const picked = fitting.slice(0, criteria.limit + SPARE);
  if (!picked.length) return done([], [...rejected]);

  onEvent({ type: "phase", phase: "details", ads: picked.length });
  const details = await readDetails(picked, reader);
  signal.throwIfAborted();
  const now = today();
  const tooOld = (posted: Day | null) => posted !== null && posted < addDays(now, -MAX_AGE);
  const live = picked.flatMap((ad, i) => {
    const detail = details[i];
    if (detail && !tooOld(detail.posted)) return [{ ...ad, ...detail }];
    rejected.add(ad.key);
    return [];
  });
  if (!live.length) return done([], [...rejected]);
  // in small groups side by side: filling in twenty cards at once would take three times as long
  const groups = Array.from({ length: Math.ceil(live.length / GROUP) }, (_, i) => live.slice(i * GROUP, (i + 1) * GROUP));
  const answers = await Promise.all(
    groups.map(async (group) => {
      const prompt = detailPrompt(criteria, group, formatDay(now));
      const answer = await ask({ system: detailSystem(lang), prompt, schema: DETAIL_SCHEMA, signal });
      const { offers } = answer as { offers: DetailAnswer[] };
      return group.map((_, i) => offers.find((offer) => offer.number === i + 1));
    }),
  );
  const read = answers.flat();

  const offers: Offer[] = [];
  for (const [i, ad] of live.entries()) {
    const card = read[i];
    if (!card) continue;
    // what the site states for search engines is certain; what the assistant read on the page comes second
    const posted = ad.posted ?? (isDay(card.posted) && card.posted <= now ? card.posted : null);
    const offer: Offer = {
      company: clean(card.company, "?"),
      role: clean(card.role, "?"),
      location: clean(card.location),
      salary: clean(card.salary),
      contact: clean(card.contact),
      summary: clean(card.summary),
      url: cleanUrl(ad.url),
      source: ad.source,
      posted,
    };
    const known = [...board, ...offers].some((other) => sameJob(other, offer));
    if (!card.fits || tooOld(posted) || known || offer.role === "?") rejected.add(ad.key);
    else if (offers.length < criteria.limit) offers.push(offer);
  }
  done(offers, [...rejected]);
}
