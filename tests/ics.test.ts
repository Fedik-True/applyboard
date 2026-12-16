import { describe, expect, it } from "vitest";
import { demoApps } from "../src/demo";
import { plannedSteps, toIcs } from "../src/logic/ics";

const NOW = "2026-12-10";
const stamp = new Date("2026-12-10T09:00:00Z");
const app = {
  id: "a1",
  company: "Sova, s.r.o.",
  role: "Tester",
  location: "Brno; centrum",
  contact: "Petra",
  url: "https://x.sk/1",
};

describe("calendar export", () => {
  it("writes a timed step as a local-time event with a reminder an hour ahead", () => {
    const ics = toIcs([{ app, step: { what: "Interview", date: "2026-12-11", time: "09:30" } }], stamp);
    expect(ics).toContain("DTSTART:20261211T093000\r\n");
    expect(ics).toContain("DTSTAMP:20261210T090000Z\r\n");
    expect(ics).toContain("TRIGGER:-PT1H\r\n");
    expect(ics).toContain("SUMMARY:Interview · Sova\\, s.r.o.\r\n");
    expect(ics).toContain("LOCATION:Brno\\; centrum\r\n");
    expect(ics).toContain("DESCRIPTION:Tester\\nPetra\\nhttps://x.sk/1\r\n");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("writes a step without a time as an all-day event, over the end of the year too", () => {
    const ics = toIcs([{ app, step: { what: "Answer", date: "2026-12-31" } }], stamp);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261231\r\n");
    expect(ics).toContain("DTEND;VALUE=DATE:20270101\r\n");
  });

  it("keeps lines within 75 bytes without breaking characters", () => {
    const what = "Veľmi dôležitý technický pohovor ".repeat(8);
    const ics = toIcs([{ app, step: { what, date: "2026-12-31" } }], stamp);
    const bytes = new TextEncoder();
    for (const line of ics.split("\r\n")) expect(bytes.encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.replace(/\r\n /g, "")).toContain(`SUMMARY:${what} · Sova`);
  });

  it("keeps backslashes and every kind of line break as text", () => {
    const step = { what: "C:\\new; a, b", date: "2026-12-20" };
    const text = toIcs([{ app: { id: "x", company: "A\rB", role: "", location: "", contact: "", url: "" }, step }]);
    expect(text).toContain("SUMMARY:C:\\\\new\\; a\\, b · A\\nB\r\n");
  });

  it("takes the steps that are still ahead", () => {
    const apps = demoApps(NOW, "en");
    expect(plannedSteps(apps, NOW).map((s) => s.app.company)).toEqual([
      "Sova Labs",
      "Nordlake Software",
      "Vlna Energy",
      "Lumenfield",
    ]);
    expect(plannedSteps(apps, "2026-12-12").map((s) => s.app.company)).toEqual(["Sova Labs", "Lumenfield"]);
  });
});
