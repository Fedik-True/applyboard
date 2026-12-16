import type { Criteria, Plan, PortalReport } from "../../src/logic/jobSearch";
import { fold } from "../../src/logic/board";
import { extractAds, type Ad } from "./html";
import { isAdOf, PORTALS, queryFor, type Portal } from "./portals";
import type { AiName } from "../../src/logic/ai";
import { allowed, parseRobots } from "./robots";

const HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; job-board-helper/1.0)",
  "accept-language": "sk,cs;q=0.9,en;q=0.5",
  accept: "text/html,application/xhtml+xml,*/*;q=0.5",
};
const TIMEOUT = 20_000;
const MAX_PAGE = 4_000_000;
/** One site gets one request at a time with a pause in between; more sites are read side by side. */
const PAUSE = 250;
const SITES_AT_ONCE = 8;
const PAGES_PER_SITE = 9;

export class Forbidden extends Error {}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(url: string, signal: AbortSignal): Promise<{ status: number; url: string; text: string }> {
  const response = await fetch(url, { headers: HEADERS, signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]) });
  let text = "";
  const reader = response.body?.pipeThrough(new TextDecoderStream()).getReader();
  while (reader && text.length < MAX_PAGE) {
    const { done, value } = await reader.read();
    if (done) break;
    text += value;
  }
  // the rest of an endless page isn't worth waiting for
  if (text.length >= MAX_PAGE) await reader?.cancel();
  return { status: response.status, url: response.url, text };
}

export class Reader {
  private robots = new Map<string, ReturnType<typeof parseRobots>>();

  constructor(
    readonly signal: AbortSignal,
    /** Who the pages are read for. */
    private ai: AiName = "claude",
  ) {}

  private async rules(origin: string) {
    const known = this.robots.get(origin);
    if (known) return known;
    const { status, text } = await get(`${origin}/robots.txt`, this.signal);
    // no such file means no limits; a site in trouble should be left alone
    if (status >= 500) throw new Error(`robots.txt: ${status}`);
    const rules = parseRobots(status === 200 && !/<html/i.test(text) ? text : "");
    this.robots.set(origin, rules);
    return rules;
  }

  async check(url: string): Promise<void> {
    if (!allowed(await this.rules(new URL(url).origin), url, this.ai)) throw new Forbidden(url);
  }

  async page(url: string) {
    await this.check(url);
    return get(url, this.signal);
  }
}

/** All the ads one site has for the query. Throws only when not a single page could be read. */
async function readPortal(portal: Portal, query: NonNullable<ReturnType<typeof queryFor>>, reader: Reader): Promise<Ad[]> {
  if (portal.load) return portal.load(query, reader.signal);
  const ads = new Map<string, Ad>();
  let read = 0;
  let failure: unknown;
  const urls = await portal.urls(query, (url) => reader.page(url));
  for (const [i, url] of [...new Set(urls)].slice(0, PAGES_PER_SITE).entries()) {
    if (i) await wait(PAUSE);
    try {
      const page = await reader.page(url);
      // 404 is how some sites say "no such town here" or "nothing found"
      if (page.status !== 404 && page.status >= 400) throw new Error(`${url}: ${page.status}`);
      read++;
      for (const ad of extractAds(page.text, page.url, (u) => isAdOf(portal, u))) if (!ads.has(ad.url)) ads.set(ad.url, ad);
    } catch (e) {
      failure = e;
    }
  }
  if (!read) throw failure;
  return [...ads.values()];
}

/** Does a title look like the job at all? For sites that list everything. */
export function titleFits(ad: Ad, plan: Plan): boolean {
  const words = fold(ad.text);
  return plan.titleWords.some((start) => new RegExp(`(^|[^a-z0-9])${start.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(words));
}

export interface PortalAds {
  portal: Portal;
  ads: Ad[];
}

export async function readPortals(
  criteria: Criteria,
  plan: Plan,
  reader: Reader,
  onReport: (report: PortalReport) => void,
  portals: Portal[] = PORTALS,
): Promise<PortalAds[]> {
  const queue = [...portals];
  const results: PortalAds[] = [];
  const work = async () => {
    for (let portal = queue.shift(); portal && !reader.signal.aborted; portal = queue.shift()) {
      const query = queryFor(portal.country, criteria, plan);
      if (!query) {
        onReport({ name: portal.name, status: "far", ads: 0 });
        continue;
      }
      try {
        const ads = await readPortal(portal, query, reader);
        results.push({ portal, ads });
        onReport({ name: portal.name, status: "ok", ads: ads.length });
      } catch (e) {
        onReport({ name: portal.name, status: e instanceof Forbidden ? "robots" : "unavailable", ads: 0 });
      }
    }
  };
  await Promise.all(Array.from({ length: SITES_AT_ONCE }, work));
  // in the order of the list, not of who answered first
  return results.sort((a, b) => portals.indexOf(a.portal) - portals.indexOf(b.portal));
}
