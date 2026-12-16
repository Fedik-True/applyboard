import { fold } from "../../src/logic/board";
import type { Criteria, Plan, Town } from "../../src/logic/jobSearch";
import type { Ad } from "./html";

/*
 * Slovak and Czech job sites and how to search each of them. Left out on purpose: LinkedIn, Indeed,
 * Glassdoor, Volnamista, Careerjet, Jooble, Inwork and Annonce, which refuse programs, and the Slovak
 * state portal, which shows its list only after signing in.
 */

export interface Query {
  terms: string[];
  /** Empty: the whole country. */
  towns: Town[];
  /** The place from the form, when it's in this site's country; sites that know distances take it from here. */
  center: Town | null;
  distance: number;
  remote: boolean;
}

/** Fetches a page of the site, for what has to be looked up before the search itself. */
export type Read = (url: string) => Promise<{ text: string }>;

export interface Portal {
  name: string;
  country: "sk" | "cz";
  /** Ads may only lead to these domains and their subdomains. */
  hosts: string[];
  /** What the path of an ad looks like. */
  ad: RegExp;
  /** The site searches by itself; otherwise it lists everything and titles are compared here. */
  searches: boolean;
  urls: (q: Query, read: Read) => string[] | Promise<string[]>;
  /** For a site with a public interface for AI assistants instead of pages to read. */
  load?: (q: Query, signal: AbortSignal) => Promise<Ad[]>;
}

const slug = (text: string) =>
  fold(text)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const region = (town: Town) => slug(town.region.replace(/\bkraj\b/i, ""));
const enc = encodeURIComponent;

/** The smallest distance the site offers that still covers the wanted one, else its largest. */
const step = (wanted: number, offered: number[]) => offered.find((d) => d >= wanted) ?? offered[offered.length - 1];

/** Every term in every place: in the centre alone when the site can look around it, else in each town. */
function each(q: Query, withDistance: boolean, url: (term: string, town: Town | null) => string): string[] {
  const places = !q.towns.length ? [null] : withDistance && q.center ? [q.center] : q.towns;
  return places.flatMap((place) => q.terms.map((term) => url(term, place)));
}

/** The big sites fill more than a page with the main term. */
const withNextPage = ([first, ...rest]: string[], name: string) => [first, `${first}&${name}=2`, ...rest];

const byTown = (q: Query, url: (town: Town) => string, whole: string[]) => (q.towns.length ? q.towns.map(url) : whole);

// ------------------------------------------------------------------ sites that come as a pair

type Urls = (q: Query) => string[];

const profesia = (host: string, word: string): Urls => {
  const url = (term: string, path: string, more = "") => `https://${host}/${word}/${path}?search_anywhere=${enc(term)}${more}`;
  return (q) => [
    ...withNextPage(
      each(q, true, (term, town) =>
        town
          ? url(term, `${slug(town.name)}/`, q.center && q.distance ? `&radius=radius${step(q.distance, [10, 20, 30, 100])}` : "")
          : url(term, ""),
      ),
      "page_num",
    ),
    ...(q.remote && q.towns.length ? q.terms.slice(0, 2).map((term) => url(term, "", "&remote_work=1")) : []),
  ];
};

// its search form is closed to programs, the list for a word is open
const bazos =
  (host: string): Urls =>
  (q) =>
    q.terms.map((term) => `https://${host}/inzeraty/${slug(term)}/`);

// by region: the names of districts in its addresses don't follow any rule
const zaRohom =
  (base: string): Urls =>
  (q) => {
    const regions = [...new Set(q.towns.map(region))].map((name) => `/${name === "praha" ? "hlavni-mesto-praha" : name}`);
    return (regions.length ? regions : [""]).flatMap((path) => q.terms.map((term) => `${base}${path}?keywords=${enc(term)}`));
  };

/** This site knows places only by number. */
const jenPrace: Portal["urls"] = async (q, read) => {
  const base = "https://www.jenprace.cz";
  const search = (term: string) => `${base}/nabidky?subjects%5B%5D=${enc(term)}`;
  if (!q.towns.length) return q.terms.map(search);
  const places: number[] = [];
  for (const town of q.towns) {
    const { text } = await read(`${base}/data-locations.json?q=${enc(town.name)}`);
    const { results = [] } = JSON.parse(text) as { results?: { id: number; text: string }[] };
    const place = results.find((r) => slug(r.text) === slug(town.name)) ?? results[0];
    if (place) places.push(place.id);
  }
  return places.flatMap((id) => q.terms.map((term) => `${search(term)}&locations%5B%5D=${id}`));
};

const noFluff =
  (country: string): Urls =>
  (q) =>
    each(q, false, (term, town) => {
      const place = town ? `/${slug(town.name)}` : "";
      return `https://nofluffjobs.com/${country}${place}?criteria=${enc(`keyword=${term}`)}`;
    });

// ------------------------------------------------------------------ StartupJobs, through its interface for AI assistants

const STARTUPJOBS = "https://back.startupjobs.cz/api/mcp";

interface StartupJob {
  id: number;
  name: Record<string, string>;
  slug: Record<string, string>;
  salary: unknown;
  seniorities: string[];
  locationPreferences: string[];
  locations: { name: Record<string, string> }[];
  company: { name: string };
}

async function startupJobs(q: Query, cancelled: AbortSignal): Promise<Ad[]> {
  let session: string | null = null;
  const call = async (method: string, params: object, id?: number) => {
    const response = await fetch(STARTUPJOBS, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(session ? { "mcp-session-id": session } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", ...(id ? { id } : {}), method, params }),
      signal: AbortSignal.any([cancelled, AbortSignal.timeout(15_000)]),
    });
    if (!response.ok) throw new Error(`StartupJobs: ${response.status}`);
    session ??= response.headers.get("mcp-session-id");
    const body = await response.text();
    return id ? JSON.parse(body.replace(/^[\s\S]*?^data: /m, "")) : null;
  };
  await call(
    "initialize",
    { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "job-board-helper", version: "1.0" } },
    1,
  );
  await call("notifications/initialized", {});

  const any = (text: Record<string, string> | undefined) => Object.values(text ?? {}).find(Boolean) ?? "";
  const ads = new Map<number, Ad>();
  const queries = [
    ...each(q, false, (term, town) => [term, town?.name].filter(Boolean).join(" "))
      .slice(0, 5)
      .map((query) => ({ query })),
    ...(q.remote ? [{ query: q.terms[0], locationPreferences: ["remote"] }] : []),
  ];
  for (const args of queries) {
    const answer = await call("tools/call", { name: "search_offers", arguments: { ...args, itemsPerPage: 20 } }, 2);
    const { member = [] } = JSON.parse(answer.result.content[0].text) as { member?: StartupJob[] };
    for (const job of member) {
      const places = job.locations.map((l) => any(l.name)).join("; ");
      const text = [any(job.name), job.company.name, places, job.locationPreferences.join("/"), job.seniorities.join("/")];
      ads.set(job.id, {
        url: `https://www.startupjobs.cz/nabidka/${job.id}/${any(job.slug)}`,
        text: text.filter(Boolean).join(" | "),
      });
    }
  }
  return [...ads.values()];
}

// ------------------------------------------------------------------ the list

const UUID = "[0-9a-f]{8}-[0-9a-f-]{27}";
const ALMA_AD = new RegExp(`^/(rpd|pd|fp|jof)/|/nabidka/${UUID}`);

export const PORTALS: Portal[] = [
  {
    name: "Profesia.sk",
    country: "sk",
    hosts: ["profesia.sk"],
    ad: /^\/praca\/[^/]+\/O\d+/,
    searches: true,
    urls: profesia("www.profesia.sk", "praca"),
  },
  {
    name: "Kariéra.sk",
    country: "sk",
    hosts: ["kariera.zoznam.sk"],
    ad: /^\/pracovna-ponuka\/\d+/,
    searches: false,
    urls: (q) => {
      const base = "https://kariera.zoznam.sk/pracovne-ponuky/vsetky";
      const pages = byTown(q, (town) => `${base}/${slug(town.name)}`, ["https://kariera.zoznam.sk/pracovne-ponuky"]);
      // the first place is where most of it is, so look there deeper
      return [pages[0], `${pages[0]}?page=2`, `${pages[0]}?page=3`, ...pages.slice(1)];
    },
  },
  {
    name: "Worki.sk",
    country: "sk",
    hosts: ["worki.sk"],
    ad: /^\/ponuka-prace\/[^/]+\/\d+-/,
    // searches for a word only in the whole country, so the newest in the region are read as well
    searches: false,
    urls: (q) => [
      ...q.terms.map((term) => `https://www.worki.sk/ponuka-prace?keywords%5Bselections%5D=${enc(`keyword_${term}`)}`),
      ...new Set(q.towns.map((town) => `https://www.worki.sk/ponuka-prace/1/${region(town)}-kraj`)),
    ],
  },
  {
    name: "Pretlak",
    country: "sk",
    hosts: ["pretlak.com"],
    ad: /^\/job\/[^/]+\/[^/]+/,
    searches: false,
    urls: () => ["https://pretlak.com/"],
  },
  {
    name: "Práca za rohom",
    country: "sk",
    hosts: ["pracazarohom.sk"],
    ad: /^\/dl\/jd\//,
    searches: true,
    urls: zaRohom("https://www.pracazarohom.sk/ponuky"),
  },
  {
    name: "No Fluff Jobs SK",
    country: "sk",
    hosts: ["nofluffjobs.com"],
    ad: /^\/sk\/job\//,
    searches: true,
    urls: noFluff("sk"),
  },
  {
    name: "Brigada.sk",
    country: "sk",
    hosts: ["brigada.sk"],
    ad: /^\/brigady-na-slovensku\/.+-\d{4,}$/,
    searches: false,
    urls: () => ["https://www.brigada.sk/brigady-na-slovensku"],
  },
  {
    name: "Fajn brigády SK",
    country: "sk",
    hosts: ["fajn-brigady.sk"],
    ad: /^\/brigady\/.+\/\d{6,}-/,
    searches: false,
    urls: (q) =>
      byTown(q, (town) => `https://www.fajn-brigady.sk/brigady/${slug(town.name)}/`, ["https://www.fajn-brigady.sk/brigady/"]),
  },
  {
    name: "Bazoš.sk",
    country: "sk",
    hosts: ["praca.bazos.sk"],
    ad: /^\/inzerat\/\d+/,
    searches: true,
    urls: bazos("praca.bazos.sk"),
  },
  {
    name: "Lugera",
    country: "sk",
    hosts: ["lugera.sk"],
    ad: /^\/praca\/.+-\d+\/?$/,
    searches: true,
    urls: (q) => q.terms.map((term) => `https://lugera.sk/vyhladavanie-ponuk-prace/?keyword=${enc(term)}`),
  },
  {
    name: "Trenkwalder",
    country: "sk",
    hosts: ["sk.trenkwalder.com"],
    ad: /^\/jobs\/[A-Za-z0-9]{15,}/,
    searches: false,
    urls: () => ["https://sk.trenkwalder.com/jobs"],
  },
  {
    name: "Talent Solutions",
    country: "sk",
    hosts: ["talent-solutions.sk"],
    ad: /^\/(en\/)?pozicia\/./,
    searches: false,
    urls: () => ["https://www.talent-solutions.sk/aktualne-pozicie/"],
  },
  {
    name: "Jobs.cz",
    country: "cz",
    hosts: ["jobs.cz"],
    ad: ALMA_AD,
    searches: true,
    // two versions of the site run side by side, each with names of its own for the same things
    urls: (q) =>
      withNextPage(
        each(q, true, (term, town) => {
          const km = step(q.distance, [10, 20, 30, 40, 50]);
          const around = town && q.center && q.distance ? `&locality%5Bradius%5D=${km}&radius=${km}` : "";
          const word = enc(term);
          return `https://www.jobs.cz/prace/${town ? `${slug(town.name)}/` : ""}?q%5B%5D=${word}&keywords%5B%5D=${word}${around}`;
        }),
        "page",
      ),
  },
  {
    name: "Prace.cz",
    country: "cz",
    hosts: ["prace.cz", "jobs.cz"],
    ad: ALMA_AD,
    searches: true,
    urls: (q) =>
      each(
        q,
        false,
        (term, town) => `https://www.prace.cz/nabidky/${town ? `${slug(town.name)}/` : ""}?keywords%5B%5D=${enc(term)}`,
      ),
  },
  {
    name: "StartupJobs",
    country: "cz",
    hosts: ["startupjobs.cz"],
    ad: /^\/nabidka\/\d+/,
    searches: true,
    urls: () => [],
    load: startupJobs,
  },
  {
    name: "Profesia.cz",
    country: "cz",
    hosts: ["profesia.cz"],
    ad: /^\/prace\/[^/]+\/O\d+/,
    searches: true,
    urls: profesia("www.profesia.cz", "prace"),
  },
  {
    name: "JenPráce",
    country: "cz",
    hosts: ["jenprace.cz"],
    ad: /^\/nabidka\/[^/]+\//,
    searches: true,
    urls: jenPrace,
  },
  {
    name: "Práce za rohem",
    country: "cz",
    hosts: ["pracezarohem.cz"],
    ad: /^\/dl\/jd\//,
    searches: true,
    urls: zaRohom("https://www.pracezarohem.cz/nabidky"),
  },
  {
    name: "Easy-práce",
    country: "cz",
    hosts: ["easy-prace.cz"],
    ad: /^\/nabidka\/[^/]+\/\d+/,
    searches: true,
    urls: (q) =>
      each(
        q,
        false,
        (term, town) => `https://www.easy-prace.cz/nabidka-zamestnani${town ? `/${slug(town.name)}` : ""}?h_text=${enc(term)}`,
      ),
  },
  {
    name: "DobráPráce",
    country: "cz",
    hosts: ["dobraprace.cz"],
    ad: /^\/\d{5,}-/,
    searches: false,
    urls: (q) =>
      byTown(q, (town) => `https://www.dobraprace.cz/nabidka-prace/${slug(town.name)}/`, [
        "https://www.dobraprace.cz/nabidka-prace/",
      ]),
  },
  {
    name: "Práce-brigády",
    country: "cz",
    hosts: ["prace-brigady.cz"],
    ad: /^\/inzerat\.php\?id=\d+/,
    searches: false,
    urls: (q) =>
      byTown(q, (town) => `https://www.prace-brigady.cz/prace/${slug(town.name)}/`, ["https://www.prace-brigady.cz/prace/"]),
  },
  {
    name: "Talent.com",
    country: "cz",
    hosts: ["cz.talent.com"],
    ad: /^\/view\?.*id=/,
    searches: true,
    urls: (q) =>
      each(q, true, (term, town) => {
        const place = town ? `&l=${enc(town.name)}${q.center && q.distance ? `&radius=${q.distance}` : ""}` : "";
        return `https://cz.talent.com/jobs?k=${enc(term)}${place}`;
      }),
  },
  {
    name: "Jobstack.it",
    country: "cz",
    hosts: ["jobstack.it"],
    ad: /^\/it-job\//,
    searches: true,
    urls: (q) =>
      each(
        q,
        false,
        (term, town) => `https://www.jobstack.it/it-jobs?keywords=${enc(term)}${town ? `&location=${slug(town.name)}` : ""}`,
      ),
  },
  {
    name: "Cocuma",
    country: "cz",
    hosts: ["cocuma.cz"],
    ad: /^\/job\/[^/]+\/\d+/,
    searches: false,
    urls: () => ["https://www.cocuma.cz/jobs/"],
  },
  {
    name: "Expats.cz",
    country: "cz",
    hosts: ["expats.cz"],
    ad: /^\/jobs\/offer\//,
    searches: false,
    urls: () => ["https://www.expats.cz/jobs/offers"],
  },
  {
    name: "KdeJePráce",
    country: "cz",
    hosts: ["kdejeprace.cz"],
    ad: /^\/nabidka-prace\//,
    searches: true,
    urls: (q) =>
      each(
        q,
        false,
        (term, town) => `https://www.kdejeprace.cz/hledat?fulltext=${enc([term, town?.name].filter(Boolean).join(" "))}`,
      ),
  },
  {
    name: "Pracomat",
    country: "cz",
    hosts: ["pracomat.cz"],
    ad: /^\/prace\/\d+_\d+/,
    searches: true,
    urls: (q) => q.terms.map((term) => `https://www.pracomat.cz/hledam-praci/${slug(term)}`),
  },
  {
    name: "Flek.cz",
    country: "cz",
    hosts: ["flek.cz"],
    ad: /^\/nabidka\/[^/]+\/\d+/,
    searches: false,
    urls: (q) => byTown(q, (town) => `https://www.flek.cz/prace/${slug(town.name)}/`, ["https://www.flek.cz/prace/"]),
  },
  {
    name: "Kariera.cz",
    country: "cz",
    hosts: ["kariera.cz"],
    ad: /^\/prace\/.+-\d{5,}/,
    searches: true,
    urls: (q) => q.terms.map((term) => `https://www.kariera.cz/prace/?q=${enc(term)}`),
  },
  {
    name: "No Fluff Jobs CZ",
    country: "cz",
    hosts: ["nofluffjobs.com"],
    ad: /^\/cz\/job\//,
    searches: true,
    urls: noFluff("cz"),
  },
  {
    name: "Randstad",
    country: "cz",
    hosts: ["randstad.cz"],
    ad: /^\/jobs\/.+_t-\d+/,
    searches: false,
    urls: (q) => q.terms.map((term) => `https://www.randstad.cz/jobs/?text=${enc(term)}`),
  },
  {
    name: "ManpowerGroup",
    country: "cz",
    hosts: ["manpower.cz"],
    ad: /^\/nabidky-prace\/.+--\d+/,
    searches: false,
    urls: () => ["https://manpower.cz/nabidky-prace/"],
  },
  {
    name: "GastroJobs",
    country: "cz",
    hosts: ["gastrojobs.cz"],
    ad: /^\/cs\/inzerat\/\d+/,
    searches: false,
    urls: () => ["https://gastrojobs.cz/cs/inzeraty/"],
  },
  {
    name: "Bazoš.cz",
    country: "cz",
    hosts: ["prace.bazos.cz"],
    ad: /^\/inzerat\/\d+/,
    searches: true,
    urls: bazos("prace.bazos.cz"),
  },
];

/** What to ask a country's sites for; null when nothing there can be near enough. */
export function queryFor(country: "sk" | "cz", criteria: Criteria, plan: Plan): Query | null {
  const towns = plan.anywhere ? [] : plan.towns[country].slice(0, 3);
  // "the whole of Slovakia" is nowhere near the Czech sites; no place at all is both countries
  const whole = plan.anywhere && (plan.centerCountry === "other" || plan.centerCountry === country);
  if (!towns.length && !whole && !criteria.remote) return null;
  const here = plan.centerCountry === country && towns.length > 0;
  return {
    terms: plan.terms[country],
    towns,
    center: here ? towns[0] : null,
    distance: criteria.distance,
    remote: criteria.remote,
  };
}

export function isAdOf(portal: Portal, url: URL): boolean {
  const own = portal.hosts.some((host) => url.host === host || url.host.endsWith(`.${host}`));
  return own && portal.ad.test(url.pathname + url.search);
}
