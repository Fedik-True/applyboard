import { describe, expect, it } from "vitest";
import { attentionFor, upNext } from "../src/logic/attention";
import { reducer, type BoardState } from "../src/logic/board";
import { addDays, daysBetween, isDay, relativeDay, today, weekStart } from "../src/logic/dates";
import { computeStats } from "../src/logic/stats";
import { demoApps } from "../src/demo";
import type { Application, Draft } from "../src/types";

const NOW = "2026-12-10"; // a Thursday

function app(over: Partial<Application> & Pick<Application, "id">): Application {
  return {
    company: "Acme",
    role: "Tester",
    stage: "applied",
    location: "",
    salary: "",
    source: "",
    url: "",
    contact: "",
    notes: "",
    nextStep: null,
    closedReason: null,
    appliedOn: "2026-12-01",
    followedUpOn: null,
    history: [],
    createdOn: "2026-12-01",
    ...over,
  };
}

const empty: BoardState = { apps: [], demo: false, deleted: null };

function run(state: BoardState, ...actions: Parameters<typeof reducer>[1][]): BoardState {
  return actions.reduce(reducer, state);
}

describe("dates", () => {
  it("counts whole days across the switch to summer time", () => {
    expect(daysBetween("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetween("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetween("2026-12-10", "2026-12-01")).toBe(-9);
  });

  it("knows which dates exist", () => {
    expect(isDay("2028-02-29")).toBe(true);
    expect(isDay("2026-02-29")).toBe(false);
    expect(isDay("2026-13-01")).toBe(false);
    expect(isDay("10.12.2026")).toBe(false);
    expect(isDay(20261210)).toBe(false);
  });

  it("uses the local date, not UTC", () => {
    // 23:30 local time is still the same day, wherever the test runs
    expect(today(new Date(2026, 11, 31, 23, 30))).toBe("2026-12-31");
    expect(today(new Date(2027, 0, 1, 0, 15))).toBe("2027-01-01");
  });

  it("starts weeks on Monday", () => {
    expect(weekStart("2026-12-10")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2027-01-01")).toBe("2026-12-28");
  });

  it("describes days the way people say them", () => {
    expect(relativeDay(NOW, NOW)).toBe("today");
    expect(relativeDay("2026-12-11", NOW)).toBe("tomorrow");
    expect(relativeDay("2026-12-09", NOW)).toBe("yesterday");
    expect(relativeDay("2026-12-14", NOW)).toBe("Mon 14 Dec");
    expect(relativeDay("2027-01-20", NOW)).toBe("20 Jan 2027");
    expect(relativeDay("2026-12-05", NOW)).toBe("5 days ago");
  });
});

describe("what needs attention", () => {
  it("puts planned steps first, by how soon they are", () => {
    const overdue = app({ id: "a", nextStep: { what: "Send the CV", date: "2026-12-08" } });
    const todayStep = app({ id: "b", nextStep: { what: "Call", date: NOW, time: "14:00" } });
    const soon = app({ id: "c", stage: "interview", nextStep: { what: "Interview", date: "2026-12-11", time: "10:00" } });
    const later = app({ id: "d", nextStep: { what: "Interview", date: "2026-12-30" } });

    expect(attentionFor(overdue, NOW)).toMatchObject({ kind: "overdue", label: "Overdue by 2 days" });
    expect(attentionFor(todayStep, NOW)).toMatchObject({ kind: "today", label: "Today, 14:00" });
    expect(attentionFor(soon, NOW)).toMatchObject({ kind: "soon", label: "Tomorrow, 10:00", what: "Interview" });
    expect(attentionFor(later, NOW)).toBeNull();
    expect(upNext([later, soon, todayStep, overdue], NOW).map((x) => x.app.id)).toEqual(["a", "b", "c"]);
  });

  it("suggests a follow-up after a week of silence, and giving up after a month", () => {
    expect(attentionFor(app({ id: "a", appliedOn: "2026-12-04" }), NOW)).toBeNull();
    expect(attentionFor(app({ id: "a", appliedOn: "2026-12-03" }), NOW)).toMatchObject({
      kind: "follow-up",
      label: "No reply for 7 days",
    });
    expect(attentionFor(app({ id: "a", appliedOn: "2026-11-01" }), NOW)).toMatchObject({
      kind: "stale",
      label: "No reply for 5 weeks",
    });
  });

  it("counts from the last follow-up or stage change, not from applying", () => {
    expect(attentionFor(app({ id: "a", appliedOn: "2026-11-20", followedUpOn: "2026-12-06" }), NOW)).toBeNull();
    const interviewed = app({
      id: "a",
      stage: "interview",
      appliedOn: "2026-11-01",
      history: [{ stage: "interview", date: "2026-12-02" }],
    });
    // after an interview, waiting a bit longer is normal
    expect(attentionFor(interviewed, NOW)).toBeNull();
    expect(attentionFor(interviewed, "2026-12-12")).toMatchObject({ kind: "follow-up", label: "No news for 10 days" });
  });

  it("leaves closed applications and the wishlist alone", () => {
    expect(
      attentionFor(app({ id: "a", stage: "closed", appliedOn: "2026-10-01", nextStep: { what: "x", date: "2026-12-01" } }), NOW),
    ).toBeNull();
    expect(attentionFor(app({ id: "a", stage: "wishlist", appliedOn: null }), NOW)).toBeNull();
    expect(
      attentionFor(app({ id: "a", stage: "wishlist", appliedOn: null, nextStep: { what: "Apply by", date: "2026-12-12" } }), NOW),
    ).toMatchObject({
      kind: "soon",
    });
  });
});

describe("the board", () => {
  const draft = (over: Partial<Draft> = {}): Draft => ({ company: "  Sova Labs ", role: "Junior developer", ...over });

  it("adds new cards on top, trimmed, with a first history entry", () => {
    const s = run(
      empty,
      { type: "add", draft: draft(), today: NOW },
      { type: "add", draft: draft({ company: "Second" }), today: NOW },
    );
    expect(s.apps.map((a) => a.company)).toEqual(["Second", "Sova Labs"]);
    expect(s.apps[1]).toMatchObject({
      stage: "wishlist",
      appliedOn: null,
      history: [{ stage: "wishlist", date: NOW }],
      createdOn: NOW,
    });
  });

  it("dates the application when it's added straight to Applied, unless a date is given", () => {
    const s = run(
      empty,
      { type: "add", draft: draft({ stage: "applied" }), today: NOW },
      { type: "add", draft: draft({ stage: "applied", appliedOn: "2026-12-01" }), today: NOW },
    );
    expect(s.apps.map((a) => a.appliedOn)).toEqual(["2026-12-01", NOW]);
  });

  it("records each move and dates the application only once", () => {
    let s = run(empty, { type: "add", draft: draft(), today: "2026-12-01" });
    const id = s.apps[0].id;
    s = run(
      s,
      { type: "move", id, stage: "applied", beforeId: null, today: "2026-12-02" },
      { type: "move", id, stage: "interview", beforeId: null, today: "2026-12-08" },
      { type: "move", id, stage: "applied", beforeId: null, today: "2026-12-09" },
    );
    expect(s.apps[0].appliedOn).toBe("2026-12-02");
    expect(s.apps[0].history.map((h) => `${h.stage} ${h.date}`)).toEqual([
      "wishlist 2026-12-01",
      "applied 2026-12-02",
      "interview 2026-12-08",
      "applied 2026-12-09",
    ]);
  });

  it("drops the next step on closing and the reason on reopening", () => {
    let s = run(empty, {
      type: "add",
      draft: draft({ stage: "interview", nextStep: { what: "Call", date: "2026-12-12" } }),
      today: NOW,
    });
    const id = s.apps[0].id;
    s = run(s, { type: "update", id, patch: { stage: "closed", closedReason: "rejected" }, today: NOW });
    expect(s.apps[0]).toMatchObject({ stage: "closed", closedReason: "rejected", nextStep: null });
    s = run(s, { type: "move", id, stage: "interview", beforeId: null, today: NOW });
    expect(s.apps[0].closedReason).toBeNull();
  });

  it("keeps the order inside columns", () => {
    const apps = [app({ id: "a" }), app({ id: "b" }), app({ id: "w", stage: "wishlist" }), app({ id: "c" })];
    const s0: BoardState = { ...empty, apps };
    const order = (s: BoardState) => s.apps.filter((a) => a.stage === "applied").map((a) => a.id);

    expect(order(run(s0, { type: "move", id: "c", stage: "applied", beforeId: "a", today: NOW }))).toEqual(["c", "a", "b"]);
    expect(order(run(s0, { type: "move", id: "a", stage: "applied", beforeId: null, today: NOW }))).toEqual(["b", "c", "a"]);
    // a card moved into a column goes before the card it was dropped on, or to the end
    const s1 = run(s0, { type: "move", id: "w", stage: "applied", beforeId: "b", today: NOW });
    expect(order(s1)).toEqual(["a", "w", "b", "c"]);
    const s2 = run(s0, { type: "move", id: "b", stage: "offer", beforeId: null, today: NOW });
    expect(s2.apps.find((a) => a.id === "b")?.stage).toBe("offer");
    // dropped "before" a card that's in another column: treated as the end of the column
    expect(order(run(s0, { type: "move", id: "a", stage: "applied", beforeId: "w", today: NOW }))).toEqual(["b", "c", "a"]);
  });

  it("puts a deleted card back where it was", () => {
    const s0: BoardState = { ...empty, apps: [app({ id: "a" }), app({ id: "b" }), app({ id: "c" })] };
    const s1 = run(s0, { type: "remove", id: "b" });
    expect(s1.apps.map((a) => a.id)).toEqual(["a", "c"]);
    expect(run(s1, { type: "undoRemove" }).apps.map((a) => a.id)).toEqual(["a", "b", "c"]);
    expect(run(s1, { type: "dismissUndo" }, { type: "undoRemove" }).apps.map((a) => a.id)).toEqual(["a", "c"]);
  });

  it("restarts the follow-up clock when you follow up", () => {
    const s = run({ ...empty, apps: [app({ id: "a", appliedOn: "2026-11-20" })] }, { type: "followedUp", id: "a", today: NOW });
    expect(s.apps[0].followedUpOn).toBe(NOW);
    expect(attentionFor(s.apps[0], NOW)).toBeNull();
  });
});

describe("stats", () => {
  const sent = (id: string, appliedOn: string, extra: Partial<Application> = {}) => app({ id, appliedOn, ...extra });

  it("counts answers, but not silence or withdrawing", () => {
    const apps = [
      sent("waiting", "2026-12-08"),
      sent("interview", "2026-11-20", { stage: "interview", history: [{ stage: "interview", date: "2026-11-26" }] }),
      sent("rejected", "2026-11-10", {
        stage: "closed",
        closedReason: "rejected",
        history: [{ stage: "closed", date: "2026-11-14" }],
      }),
      sent("silent", "2026-10-01", {
        stage: "closed",
        closedReason: "no-reply",
        history: [{ stage: "closed", date: "2026-11-01" }],
      }),
      sent("withdrew", "2026-10-05", {
        stage: "closed",
        closedReason: "withdrew",
        history: [{ stage: "closed", date: "2026-10-07" }],
      }),
      app({ id: "wish", stage: "wishlist", appliedOn: null }),
    ];
    const stats = computeStats(apps, NOW);
    expect(stats.funnel).toEqual({ applied: 5, heardBack: 2, interview: 1, offer: 0 });
    expect(stats.responseRate).toBeCloseTo(0.4);
    expect(stats.waiting).toBe(1);
    // 6 days (interview) and 4 days (rejection)
    expect(stats.medianDaysToAnswer).toBe(5);
    expect(stats.closed).toEqual([
      { reason: "rejected", count: 1 },
      { reason: "no-reply", count: 1 },
      { reason: "withdrew", count: 1 },
    ]);
  });

  it("buckets applications by week, Monday to Sunday", () => {
    const apps = [sent("a", "2026-12-07"), sent("b", "2026-12-10"), sent("c", "2026-12-06"), sent("d", "2026-09-01")];
    const weeks = computeStats(apps, NOW, 3).perWeek;
    expect(weeks).toEqual([
      { week: "2026-11-23", count: 0 },
      { week: "2026-11-30", count: 1 },
      { week: "2026-12-07", count: 2 },
    ]);
  });

  it("treats differently typed sources as one", () => {
    const apps = [
      sent("a", "2026-12-01", { source: "LinkedIn" }),
      sent("b", "2026-12-01", { source: "linkedin " }),
      sent("c", "2026-12-01", { source: "Referral", stage: "interview" }),
      sent("d", "2026-12-01", { source: "" }),
    ];
    expect(computeStats(apps, NOW).bySource).toEqual([
      { source: "LinkedIn", applied: 2, interview: 0 },
      { source: "Referral", applied: 1, interview: 1 },
      // the empty ones always last, however many there are
      { source: "Not filled in", applied: 1, interview: 0 },
    ]);
  });

  it("has nothing to say about an empty board", () => {
    const stats = computeStats([], NOW);
    expect(stats.responseRate).toBeNull();
    expect(stats.medianDaysToAnswer).toBeNull();
    expect(stats.perWeek).toHaveLength(10);
  });
});

describe("the example data", () => {
  it("is consistent with itself", () => {
    const apps = demoApps(NOW);
    for (const a of apps) {
      expect(a.history.at(-1)?.stage, a.company).toBe(a.stage);
      expect(a.history[0].stage, a.company).toBe("wishlist");
      expect(
        a.history.map((h) => h.date),
        a.company,
      ).toEqual([...a.history.map((h) => h.date)].sort());
      if (a.stage !== "wishlist") expect(a.appliedOn, a.company).not.toBeNull();
      if (a.stage === "closed") expect(a.closedReason, a.company).not.toBeNull();
    }
    expect(new Set(apps.map((a) => a.id)).size).toBe(apps.length);
  });

  it("shows every kind of reminder", () => {
    const kinds = new Set(upNext(demoApps(NOW), NOW).map((x) => x.attention.kind));
    expect([...kinds].sort()).toEqual(["follow-up", "soon", "stale", "today"]);
  });

  it("always looks like a search that is happening now", () => {
    const stats = computeStats(demoApps(NOW), NOW);
    expect(stats.perWeek.at(-1)!.count).toBeGreaterThan(0);
    expect(addDays(NOW, 0)).toBe(NOW);
  });
});
