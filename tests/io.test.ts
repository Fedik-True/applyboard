import { describe, expect, it } from "vitest";
import { parseImport, toCsv, toJson } from "../src/logic/io";
import { deserialize, serialize, STORAGE_KEY } from "../src/logic/storage";
import { demoApps } from "../src/demo";

const NOW = "2026-12-10";

describe("backup files", () => {
  it("read back exactly what was written", () => {
    const apps = demoApps(NOW);
    const result = parseImport(toJson(apps), NOW);
    expect(result).toEqual({ ok: true, apps });
  });

  it("accept a bare list of applications too", () => {
    const result = parseImport(JSON.stringify([{ company: "Acme", role: "Tester", stage: "applied" }]), NOW);
    expect(result.ok && result.apps[0]).toMatchObject({
      company: "Acme",
      stage: "applied",
      notes: "",
      history: [],
      createdOn: NOW,
    });
  });

  it("say what's wrong, and where", () => {
    expect(parseImport("{nope", NOW)).toEqual({ ok: false, error: expect.stringContaining("isn't JSON") });
    expect(parseImport('{"format":"other","applications":[]}', NOW)).toEqual({
      ok: false,
      error: expect.stringContaining("wasn't exported"),
    });
    expect(parseImport('{"format":"applyboard"}', NOW)).toEqual({ ok: false, error: "No applications found in that file." });
    const bad = [
      { company: "Fine", role: "Tester", stage: "applied" },
      { company: "Broken", role: "Tester", stage: "ghosted" },
    ];
    expect(parseImport(JSON.stringify(bad), NOW)).toEqual({
      ok: false,
      error: 'Application 2 (Broken) has an unknown stage: "ghosted".',
    });
    expect(parseImport(JSON.stringify([{ company: " ", role: "x", stage: "applied" }]), NOW)).toEqual({
      ok: false,
      error: "Application 1 has no company or role.",
    });
  });

  it("clean up what they can't trust", () => {
    const raw = JSON.stringify([
      {
        id: "same",
        company: "A",
        role: "R",
        stage: "applied",
        url: "javascript:alert(1)",
        appliedOn: "2026-02-30",
        closedReason: "rejected",
        nextStep: { what: "Call", date: "tomorrow" },
        history: [{ stage: "applied", date: "2026-12-01" }, { stage: "nope", date: "2026-12-02" }, null],
        notes: 42,
      },
      { id: "same", company: "B", role: "R", stage: "closed", closedReason: "ghosted" },
    ]);
    const result = parseImport(raw, NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [a, b] = result.apps;
    expect(a).toMatchObject({
      url: "",
      appliedOn: null,
      closedReason: null,
      nextStep: null,
      notes: "",
      history: [{ stage: "applied", date: "2026-12-01" }],
    });
    expect(b.closedReason).toBeNull();
    expect(a.id).not.toBe(b.id);
  });
});

describe("CSV export", () => {
  it("quotes what needs quoting and keeps formulas from running in Excel", () => {
    const [app] = demoApps(NOW);
    const csv = toCsv([
      { ...app, company: 'Sova "Labs", s.r.o.', notes: "line one\nline two", contact: '=HYPERLINK("http://x")', salary: "-5" },
    ]);
    const [header, row] = csv.split("\r\n");
    expect(header).toBe(
      "Company,Role,Stage,Closed because,Applied on,Next step,Next step on,Location,Salary,Source,Link,Contact,Notes",
    );
    expect(row.startsWith('"Sova ""Labs"", s.r.o.",Junior Python developer,offer,')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(csv).toContain(",'-5,");
    expect(csv).toContain('"line one\nline two"');
    expect(csv.endsWith("\r\n")).toBe(true);
  });
});

describe("saving in the browser", () => {
  it("shows the examples on the first visit", () => {
    const state = deserialize(null, NOW);
    expect(state.demo).toBe(true);
    expect(state.apps.length).toBeGreaterThan(10);
  });

  it("round-trips the board and the demo flag", () => {
    const apps = demoApps(NOW).slice(0, 3);
    expect(deserialize(serialize({ apps, demo: false, deleted: null }), NOW)).toEqual({ apps, demo: false, deleted: null });
    expect(serialize({ apps, demo: false, deleted: null })).toBe(serialize({ apps, demo: false, deleted: null }));
  });

  it("keeps a copy of data it can't read instead of losing it", () => {
    const state = deserialize("{broken", NOW);
    expect(state).toEqual({ apps: [], demo: false, deleted: null });
    expect(localStorage.getItem(`${STORAGE_KEY}:unreadable`)).toBe("{broken");
  });
});
