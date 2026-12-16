import { describe, expect, it } from "vitest";
import { demoApps } from "../src/demo";
import { en } from "../src/i18n/en";
import { reducer, type BoardState } from "../src/logic/board";
import { MAX } from "../src/logic/io";
import {
  cleanUrl,
  companyName,
  loadSearch,
  newOffers,
  offerKey,
  readCriteria,
  readPlan,
  sameJob,
  saveSearch,
  SEARCH_KEY,
  toDraft,
  type Offer,
} from "../src/logic/jobSearch";

const NOW = "2026-12-10";
const offer = (patch: Partial<Offer> = {}): Offer => ({
  company: "Lumen s.r.o.",
  role: "Tester",
  location: "Trnava",
  salary: "1 500 €",
  contact: "",
  summary: "Testing.",
  url: "https://www.profesia.sk/praca/lumen/O123",
  source: "Profesia.sk",
  posted: "2026-12-01",
  ...patch,
});
const card = (patch: Partial<Offer> = {}) =>
  reducer({ apps: [], demo: false, deleted: null }, { type: "add", draft: toDraft(offer(patch), en), today: NOW }).apps[0];

describe("recognising the same ad", () => {
  it("ignores what changes with every visit, and nothing else", () => {
    const key = offerKey("https://www.profesia.sk/praca/lumen/O123?search_id=abc&utm_source=x#top");
    expect(key).toBe(offerKey("http://profesia.sk/praca/Lumen/O123/"));
    expect(offerKey("https://www.prace-brigady.cz/inzerat.php?id=1")).not.toBe(
      offerKey("https://www.prace-brigady.cz/inzerat.php?id=2"),
    );
    expect(cleanUrl("https://www.jobs.cz/rpd/2001/?searchId=a&rps=233")).toBe("https://www.jobs.cz/rpd/2001/");
    expect(offerKey("")).toBe("");
    expect(offerKey("not a link")).toBe("");
  });

  it("knows a company under its different spellings", () => {
    expect(companyName("ESET, spol. s r.o.")).toBe(companyName("Eset"));
    expect(companyName("Lidl Slovenská republika, v.o.s.")).not.toBe("");
    expect(companyName("SE")).toBe("se");
    expect(companyName("Alfa a.s.")).not.toBe(companyName("Beta a.s."));
  });

  it("tells a reworded title from another job", () => {
    const same = (a: string, b: string) => sameJob({ company: "X s.r.o.", role: a }, { company: "X", role: b });
    expect(same("Tester (m/ž)", "Tester")).toBe(true);
    expect(same("Účtovník", "uctovnik")).toBe(true);
    expect(same("Senior tester", "Tester")).toBe(false);
    expect(same("Programátor C++", "Programátor C#")).toBe(false);
    expect(sameJob({ company: "", role: "Tester" }, { company: "", role: "Tester" })).toBe(false);
  });

  it("leaves out offers that are on the board, in any column", () => {
    const closed = { ...card(), stage: "closed" as const };
    expect(newOffers([offer({ url: "https://profesia.sk/praca/lumen/O123?search_id=9" })], [closed])).toEqual([]);
    // the same job on another site
    expect(newOffers([offer({ url: "https://worki.sk/ponuka-prace/lumen/9-tester", company: "Lumen" })], [closed])).toEqual([]);
    // another job in the same company, twice in the results
    const other = offer({ role: "Účtovník", url: "https://profesia.sk/praca/lumen/O999" });
    expect(newOffers([other, { ...other, url: "https://jobs.cz/rpd/5/" }], [closed])).toEqual([other]);
  });

  it("doesn't let the made-up companies of the examples hide a real offer", () => {
    const [example] = demoApps(NOW, "en");
    const real = offer({ company: example.company, role: example.role });
    expect(newOffers([real], [example])).toEqual([real]);
  });
});

describe("offers on the board", () => {
  const cards = [offer(), offer({ role: "Developer", url: "https://profesia.sk/praca/lumen/O5" })].map((o, i) => ({
    id: `n${i}`,
    draft: toDraft(o, en),
  }));
  const before: BoardState = { apps: [card({ company: "Mine" })], demo: false, deleted: null };

  it("go to the top of the wishlist in the order they were found", () => {
    const after = reducer(before, { type: "addMany", cards, today: NOW });
    expect(after.apps.map((a) => [a.role, a.stage, a.appliedOn, a.createdOn])).toEqual([
      ["Tester", "wishlist", null, NOW],
      ["Developer", "wishlist", null, NOW],
      ["Tester", "wishlist", null, NOW],
    ]);
    expect(after.apps[0]).toMatchObject({
      source: "Profesia.sk",
      url: "https://www.profesia.sk/praca/lumen/O123",
      notes: "Testing.\n\nAd published 01.12.2026.",
    });
  });

  it("can be taken back without touching anything else", () => {
    const after = reducer(before, { type: "addMany", cards, today: NOW });
    expect(reducer(after, { type: "removeMany", ids: ["n0", "n1"] }).apps).toEqual(before.apps);
  });

  it("say when the site doesn't tell the date", () => {
    expect(toDraft(offer({ posted: null }), en).notes).toMatch(/doesn't say when/);
  });

  it("are cut to what a card can hold", () => {
    const draft = toDraft(offer({ company: "x".repeat(5000), summary: "y".repeat(200_000) }), en);
    expect(draft.company).toHaveLength(MAX.company);
    expect(draft.notes!.length).toBeLessThanOrEqual(MAX.notes);
  });
});

describe("what's remembered", () => {
  const criteria = { position: "tester", location: "Trnava", distance: 30, remote: false, wishes: "", limit: 15 };

  it("needs a job and a place, or remote work instead of the place", () => {
    expect(readCriteria(criteria)).toEqual(criteria);
    expect(readCriteria({ ...criteria, position: "  " })).toBeNull();
    expect(readCriteria({ ...criteria, location: "" })).toBeNull();
    expect(readCriteria({ ...criteria, location: "", remote: true })).toMatchObject({ location: "", remote: true });
    expect(readCriteria({ ...criteria, distance: 7, limit: 9000 })).toMatchObject({ distance: 30, limit: 15 });
    expect(readCriteria(null)).toBeNull();
  });

  it("survives a reload, and broken data doesn't break the app", () => {
    const last = { at: "2026-12-10T09:00:00.000Z", added: 3, portals: [] };
    saveSearch({ criteria, plan: null, skip: ["a"], last });
    expect(loadSearch()).toEqual({ criteria, plan: null, skip: ["a"], last });
    for (const broken of ["{", "[]", "null", '{"criteria":{}}']) {
      localStorage.setItem(SEARCH_KEY, broken);
      expect(loadSearch()).toBeNull();
    }
    localStorage.setItem(SEARCH_KEY, JSON.stringify({ criteria, plan: 5, skip: "x", last: { at: "yesterday", added: 1 } }));
    expect(loadSearch()).toEqual({ criteria, plan: null, skip: [], last: null });
  });

  it("keeps the newest of a very long list of ads already offered", () => {
    saveSearch({ criteria, plan: null, skip: Array.from({ length: 5000 }, (_, i) => `ad${i}`), last: null });
    const { skip } = loadSearch()!;
    expect(skip.length).toBeLessThan(5000);
    expect(skip.at(-1)).toBe("ad4999");
  });

  it("takes only a usable plan", () => {
    const plan = {
      placeKnown: true,
      anywhere: false,
      centerCountry: "sk",
      terms: { sk: ["tester"], cz: ["tester"] },
      titleWords: ["Účtov"],
      towns: { sk: [{ name: "Trnava", region: "Trnavský kraj" }], cz: [] },
    };
    expect(readPlan(plan)).toMatchObject({ titleWords: ["uctov"], towns: { sk: [{ name: "Trnava" }], cz: [] } });
    expect(readPlan({ ...plan, terms: { sk: [], cz: [] } })).toBeNull();
    expect(readPlan("plan")).toBeNull();
  });
});
