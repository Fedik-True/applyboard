import type { Application, ClosedReason, Day, HistoryEntry, NextStep, Stage } from "./types";
import { EXAMPLE_TEXTS } from "./i18n/examples";
import { LANGS, type Lang } from "./i18n/languages";
import { addDays, daysBetween } from "./logic/dates";

/*
 * Example data for the first visit and the live demo. Every company is made up. Dates are relative
 * to today, so the reminders and the weekly chart always look like a search that's going on now.
 */

interface Seed {
  company: string;
  role: string;
  location: string;
  source: string;
  salary?: string;
  contact?: string;
  notes?: string;
  /** Days from today, oldest first: when the card entered each stage. */
  path: [Stage, number][];
  closed?: ClosedReason;
  next?: { what: string; in: number; time?: string };
}

const SEEDS: Seed[] = [
  {
    company: "Sova Labs",
    role: "Junior Python developer",
    location: "Remote",
    source: "Referral",
    salary: "1 900 € gross",
    contact: "Tomáš Lukáč, CTO",
    notes: "Offer in writing. 1 900 € gross, 25 days off, laptop. Start in January.",
    path: [
      ["applied", -30],
      ["interview", -22],
      ["offer", -2],
    ],
    next: { what: "Answer the offer", in: 4 },
  },
  {
    company: "Nordlake Software",
    role: "Junior software tester",
    location: "Bratislava, hybrid",
    source: "LinkedIn",
    salary: "1 600–1 900 € gross",
    contact: "Petra Hudáková, HR",
    notes: "First call went well. Second round is with the QA lead: expect questions about test cases and a bug report.",
    path: [
      ["applied", -18],
      ["interview", -6],
    ],
    next: { what: "Technical interview", in: 1, time: "10:00" },
  },
  {
    company: "Vlna Energy",
    role: "AI automation junior",
    location: "Bratislava, hybrid",
    source: "Referral",
    notes: "Test task: automate an invoice inbox. Two days for it.",
    path: [
      ["applied", -14],
      ["interview", -8],
    ],
    next: { what: "Send the test task", in: 0 },
  },
  {
    company: "Ostrov Health",
    role: "IT support engineer",
    location: "Trnava",
    source: "Company website",
    notes: "Interview with the IT manager. They said they'd let me know within a week.",
    path: [
      ["applied", -25],
      ["interview", -13],
    ],
  },
  {
    company: "Serverovňa",
    role: "Junior Python developer",
    location: "Brno, hybrid",
    source: "LinkedIn",
    salary: "48–60k CZK",
    path: [["applied", -9]],
  },
  {
    company: "Hrebeň Systems",
    role: "Helpdesk technician",
    location: "Košice",
    source: "Profesia.sk",
    path: [["applied", -12]],
  },
  {
    company: "Pixelka Studio",
    role: "Automation intern",
    location: "Bratislava",
    source: "Referral",
    contact: "Marek, a friend of Lucia's",
    path: [["applied", -3]],
  },
  {
    company: "Dunaj Digital",
    role: "Junior DevOps engineer",
    location: "Bratislava",
    source: "LinkedIn",
    notes: "Wants Docker and some Linux. Mention the Compose setup.",
    path: [["applied", -5]],
  },
  {
    company: "Modrá Hora Games",
    role: "QA tester",
    location: "Remote",
    source: "StartupJobs",
    path: [["applied", -1]],
  },
  {
    company: "Čistá Linka",
    role: "IT support (1st line)",
    location: "Bratislava",
    source: "Profesia.sk",
    path: [["applied", -34]],
  },
  {
    company: "Lumenfield",
    role: "Junior QA engineer",
    location: "Bratislava, hybrid",
    source: "Company website",
    salary: "1 500–1 900 € gross",
    notes: "They ask for Playwright or Selenium. Link the e2e tests from the portfolio.",
    path: [["wishlist", -4]],
    next: { what: "Apply by", in: 2 },
  },
  {
    company: "Brightwave Analytics",
    role: "Junior data analyst",
    location: "Remote",
    source: "LinkedIn",
    notes: "SQL test in the process.",
    path: [["wishlist", -2]],
  },
  {
    company: "Kocúr Logistics",
    role: "IT support specialist",
    location: "Žilina",
    source: "Profesia.sk",
    notes: "Shift work? Ask before applying.",
    path: [["wishlist", -1]],
  },
  {
    company: "Mlyn Data",
    role: "Data engineer intern",
    location: "Remote",
    source: "LinkedIn",
    notes: "Rejected after the second round: they wanted more cloud experience.",
    path: [
      ["applied", -45],
      ["interview", -38],
      ["closed", -30],
    ],
    closed: "rejected",
  },
  {
    company: "Pinewood Retail",
    role: "Helpdesk L1",
    location: "Bratislava",
    source: "Profesia.sk",
    path: [
      ["applied", -40],
      ["closed", -33],
    ],
    closed: "rejected",
  },
  {
    company: "Atlas Print",
    role: "IT technician",
    location: "Nitra",
    source: "Profesia.sk",
    notes: "Two hours of commuting each way.",
    path: [
      ["applied", -28],
      ["closed", -21],
    ],
    closed: "withdrew",
  },
  {
    company: "Kvadrant",
    role: "Junior tester",
    location: "Brno",
    source: "LinkedIn",
    path: [
      ["applied", -52],
      ["closed", -20],
    ],
    closed: "no-reply",
  },
];

const PREFIX = "demo-";

export const isExample = (app: Application) => app.id.startsWith(PREFIX);

const translate = (text: string, lang: Lang) => (lang === "en" ? text : (EXAMPLE_TEXTS[text]?.[lang] ?? text));

export function demoApps(now: Day, lang: Lang): Application[] {
  return SEEDS.map((seed, i) => {
    const history: HistoryEntry[] = seed.path.map(([stage, offset]) => ({ stage, date: addDays(now, offset) }));
    const created = seed.path[0][0] === "wishlist" ? history[0].date : addDays(history[0].date, -1);
    if (seed.path[0][0] !== "wishlist") history.unshift({ stage: "wishlist", date: created });
    const applied = history.find((h) => h.stage === "applied");
    const next: NextStep | null = seed.next
      ? {
          what: translate(seed.next.what, lang),
          date: addDays(now, seed.next.in),
          ...(seed.next.time ? { time: seed.next.time } : {}),
        }
      : null;
    return {
      id: `${PREFIX}${i + 1}`,
      company: seed.company,
      role: translate(seed.role, lang),
      stage: history.at(-1)!.stage,
      location: translate(seed.location, lang),
      salary: translate(seed.salary ?? "", lang),
      source: translate(seed.source, lang),
      url: "",
      contact: translate(seed.contact ?? "", lang),
      notes: translate(seed.notes ?? "", lang),
      nextStep: next,
      closedReason: seed.closed ?? null,
      appliedOn: applied?.date ?? null,
      followedUpOn: null,
      history,
      createdOn: created,
    };
  });
}

const seedOf = (app: Application): Seed | undefined =>
  isExample(app) ? SEEDS[Number(app.id.slice(PREFIX.length)) - 1] : undefined;

/** Shows an example card in another language. Whatever the user has rewritten on it stays as they wrote it. */
export function translateExample(app: Application, lang: Lang): Application {
  const seed = seedOf(app);
  if (!seed) return app;
  const text = (current: string, original = "") =>
    original && LANGS.some((l) => translate(original, l) === current) ? translate(original, lang) : current;
  return {
    ...app,
    role: text(app.role, seed.role),
    location: text(app.location, seed.location),
    salary: text(app.salary, seed.salary),
    source: text(app.source, seed.source),
    contact: text(app.contact, seed.contact),
    notes: text(app.notes, seed.notes),
    nextStep: app.nextStep && { ...app.nextStep, what: text(app.nextStep.what, seed.next?.what) },
  };
}

/** Moves the dates on example cards forward by as many days as have passed since they were made. */
export function refreshExamples(apps: Application[], now: Day): Application[] {
  const created = new Map(demoApps(now, "en").map((a) => [a.id, a.createdOn]));
  return apps.map((app) => {
    const fresh = created.get(app.id);
    const days = fresh ? daysBetween(app.createdOn, fresh) : 0;
    if (days === 0) return app;
    const move = (day: Day) => addDays(day, days);
    return {
      ...app,
      createdOn: move(app.createdOn),
      appliedOn: app.appliedOn && move(app.appliedOn),
      followedUpOn: app.followedUpOn && move(app.followedUpOn),
      nextStep: app.nextStep && { ...app.nextStep, date: move(app.nextStep.date) },
      history: app.history.map((h) => ({ ...h, date: move(h.date) })),
    };
  });
}
