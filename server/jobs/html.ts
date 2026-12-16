/*
 * Reading job sites without a browser. A search page is a list of links to ads with some text around
 * each; that's the same on every site, so one function reads them all and only the shape of the ad's
 * address differs.
 */

import { isDay, parseDay } from "../../src/logic/dates";
import type { Day } from "../../src/types";

export interface Ad {
  url: string;
  /** Everything written around the link: title, company, place, salary, in whatever order. */
  text: string;
}

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  euro: "€",
  bull: "•",
  middot: "·",
};

export function decode(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return NAMED[name.toLowerCase()] ?? whole;
    const code = name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/*
 * Pages come from elsewhere and can be broken: thousands of tags that never end. A regular expression that
 * looks for the end from each of them would take minutes, so everything below goes through a page once.
 */

/** The page without comments and these elements. One that never ends stays. */
function without(html: string, names: string[]): string {
  const start = new RegExp(`<!--|<(${names.join("|")})\\b`, "gi");
  const endless = new Set<string>();
  let out = "";
  let at = 0;
  for (let m = start.exec(html); m; m = start.exec(html)) {
    const name = m[1]?.toLowerCase() ?? "";
    if (endless.has(name)) continue;
    const end = name ? new RegExp(`</${name}\\s*>`, "gi") : /-->/g;
    end.lastIndex = start.lastIndex;
    if (!end.exec(html)) {
      endless.add(name);
      continue;
    }
    out += `${html.slice(at, m.index)} `;
    at = start.lastIndex = end.lastIndex;
  }
  return out + html.slice(at);
}

const withoutCode = (html: string) => without(html, ["script", "style", "noscript", "template", "svg"]);

/** Up to the end of the last whole tag. */
const whole = (html: string) => html.slice(0, html.lastIndexOf(">") + 1);

/** Every tag of one kind: what's written in it, and where it starts and ends. */
function* tags(html: string, name: string): Generator<{ inside: string; at: number; end: number }> {
  for (const m of whole(html).matchAll(new RegExp(`<${name}\\b([^>]*)>`, "gi"))) {
    yield { inside: m[1], at: m.index, end: m.index + m[0].length };
  }
}

function href(inside: string): string | undefined {
  const m = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(inside);
  return m ? (m[1] ?? m[2]) : undefined;
}

export function toText(html: string): string {
  const page = withoutCode(html);
  const end = whole(page).length;
  return decode(page.slice(0, end).replace(/<[^>]*>/g, " ") + page.slice(end))
    .replace(/[\s​­]+/g, " ")
    .trim();
}

/** Every ad linked from the page whose address matches, with the text up to the next ad. */
export function extractAds(html: string, pageUrl: string, isAd: (url: URL) => boolean, maxText = 260): Ad[] {
  const page = withoutCode(html);
  const base = href(tags(page, "base").next().value?.inside ?? "");
  const root = base && URL.canParse(decode(base), pageUrl) ? new URL(decode(base), pageUrl).href : pageUrl;

  const found: { url: string; key: string; at: number }[] = [];
  for (const { inside, at } of tags(page, "a")) {
    let url: URL;
    try {
      url = new URL(decode(href(inside) ?? "").trim(), root);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol) || !isAd(url)) continue;
    url.hash = "";
    found.push({ url: url.href, key: url.host + url.pathname + (url.searchParams.get("id") ?? ""), at });
  }

  const ads = new Map<string, Ad>();
  // a card often links to its ad several times (logo, title, "more"): it ends where another ad begins
  const ends: number[] = [];
  for (let i = found.length - 1; i >= 0; i--) {
    const next = found[i + 1];
    ends[i] = !next ? Infinity : next.key === found[i].key ? ends[i + 1] : next.at;
  }
  for (const [i, link] of found.entries()) {
    if (ads.has(link.key)) continue;
    const piece = page.slice(link.at, Math.min(ends[i], link.at + 12_000));
    // a tag cut in half isn't text
    const half = piece.indexOf("<", whole(piece).length);
    const text = toText(half < 0 ? piece : piece.slice(0, half));
    ads.set(link.key, { url: link.url, text: text.slice(0, maxText) });
  }
  return [...ads.values()].filter((ad) => ad.text);
}

/** When the ad was published, if the site says so in the data it has for search engines. */
export function readPosted(html: string): Day | null {
  const date = html.match(/"datePosted"\s*:\s*"([^"]+)"/)?.[1] ?? "";
  return isDay(date.slice(0, 10)) ? date.slice(0, 10) : parseDay(date);
}

/** "Dátum zverejnenia: 26.11.2026": often at the very end of a long page, where it would be cut off. */
const PUBLISHED = /(zverejnen|publikovan|pridan|vložen|zveřejněn|přidán)\S{0,15}[^\d]{0,30}\d{1,2}\.\s?\d{1,2}\.\s?20\d\d/i;

/** The ad itself: the data the site publishes for search engines when there is any, else the page's text. */
export function readDetail(html: string, maxText = 2200): string {
  for (const { inside, end } of tags(html, "script")) {
    if (!/application\/ld\+json/i.test(inside)) continue;
    const stop = html.indexOf("</script", end);
    if (stop < 0) break;
    try {
      const data: unknown = JSON.parse(html.slice(end, stop));
      const items = [data, (data as { "@graph"?: unknown })?.["@graph"]].flat() as Record<string, unknown>[];
      const job = items.find((x) => x?.["@type"] === "JobPosting");
      if (!job) continue;
      const { title, hiringOrganization, jobLocation, baseSalary, employmentType, validThrough, description, jobLocationType } =
        job;
      const facts = { title, hiringOrganization, jobLocation, baseSalary, employmentType, validThrough, jobLocationType };
      return `${JSON.stringify(facts).slice(0, 900)} ${toText(toText(String(description ?? "")))}`.slice(0, maxText);
    } catch {
      /* broken JSON on their side: the text of the page will do */
    }
  }
  const body = without(withoutCode(html), ["nav", "header", "footer", "form", "select"]);
  const start = body.search(/<h1\b/i);
  const text = toText(start > 0 ? body.slice(start) : body);
  const published = text.match(PUBLISHED);
  const cutOff = published && published.index! + published[0].length > maxText;
  return text.slice(0, maxText) + (cutOff ? ` … ${published[0]}` : "");
}
