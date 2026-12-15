import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { demoApps } from "../src/demo";
import { toJson } from "../src/logic/io";
import { serialize, STORAGE_KEY } from "../src/logic/storage";

// Thursday 10 December 2026, mid-morning; only Date is faked, timers stay real
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 10, 0));
});
afterEach(() => vi.useRealTimers());

const NOW = "2026-12-10";
const column = (name: string) => screen.getByRole("region", { name: new RegExp(`^${name}`) });
const cards = () => screen.queryAllByRole("button").filter((b) => b.getAttribute("aria-roledescription") === "application card");
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");

function startWith(apps = demoApps(NOW).slice(0, 4), demo = false) {
  localStorage.setItem(STORAGE_KEY, serialize({ apps, demo, deleted: null }));
}

describe("first visit", () => {
  it("shows the examples and offers to start over", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText("This is example data")).toBeTruthy();
    expect(within(column("Offer")).getByText("Sova Labs")).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Start my own board" }));
    expect(screen.queryByText("This is example data")).toBeNull();
    expect(screen.getByText("Jobs you've found but not applied to yet.")).toBeTruthy();
    expect(saved()).toMatchObject({ demo: false, applications: [] });
  });

  it("remembers the board after a reload", () => {
    startWith();
    const { unmount } = render(<App />);
    expect(screen.queryByText("This is example data")).toBeNull();
    expect(cards()).toHaveLength(4);
    unmount();
  });
});

describe("adding and editing", () => {
  it("adds an application to the column it was started from", async () => {
    startWith([]);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Add to Applied" }));
    const dialog = screen.getByRole("dialog", { name: "New application" });
    await user.type(within(dialog).getByLabelText("Company"), "Lumenfield");
    await user.type(within(dialog).getByLabelText("Role"), "Junior QA engineer");
    await user.type(within(dialog).getByLabelText("Found it on"), "LinkedIn");
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    const card = within(column("Applied")).getByRole("button", { name: "Lumenfield, Junior QA engineer" });
    expect(within(card).getByText("Applied today")).toBeTruthy();
    expect(saved().applications[0]).toMatchObject({
      company: "Lumenfield",
      stage: "applied",
      appliedOn: NOW,
      source: "LinkedIn",
    });
  });

  it("says what's missing instead of saving", async () => {
    startWith([]);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^\+?\s*Add$/ }));
    const dialog = screen.getByRole("dialog");
    await user.type(within(dialog).getByLabelText("Role"), "Tester");
    await user.type(within(dialog).getByLabelText("Job posting"), "lumenfield.sk/jobs");
    await user.click(within(dialog).getByRole("button", { name: "Add" }));

    expect(within(dialog).getByText("Which company?")).toBeTruthy();
    expect(within(dialog).getByText(/starting with https/)).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByLabelText("Company"));
    expect(saved().applications).toEqual([]);
  });

  it("moves a card when its stage changes, and asks why it ended", async () => {
    startWith();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^Ostrov Health/ }));
    const dialog = screen.getByRole("dialog", { name: "Ostrov Health" });
    await user.selectOptions(within(dialog).getByLabelText("Stage"), "closed");
    await user.selectOptions(within(dialog).getByLabelText("Why it ended"), "rejected");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));

    const card = within(column("Closed")).getByRole("button", { name: /^Ostrov Health/ });
    expect(within(card).getByText("Rejected")).toBeTruthy();
    const stored = saved().applications.find((a: { company: string }) => a.company === "Ostrov Health");
    expect(stored.history.at(-1)).toEqual({ stage: "closed", date: NOW });
  });

  it("opens with n and closes with Escape without saving", async () => {
    startWith([]);
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard("n");
    const dialog = screen.getByRole("dialog", { name: "New application" });
    await user.type(within(dialog).getByLabelText("Company"), "Draft");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(saved().applications).toEqual([]);
  });

  it("deletes after asking, and can undo it", async () => {
    startWith();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^Vlna Energy/ }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("button", { name: /^Vlna Energy/ })).toBeNull();
    expect(saved().applications).toHaveLength(3);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getByRole("button", { name: /^Vlna Energy/ })).toBeTruthy();
    expect(saved().applications.map((a: { company: string }) => a.company)).toEqual([
      "Sova Labs",
      "Nordlake Software",
      "Vlna Energy",
      "Ostrov Health",
    ]);
  });
});

describe("finding and following up", () => {
  it("filters every column by the search", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.type(screen.getByRole("searchbox", { name: "Search applications" }), "bratislava hybrid");
    expect(screen.getByText(/of 17 match/).textContent).toMatch(/^3 of 17 match/);
    expect(within(column("Interviewing")).getByLabelText("2 of 3 shown")).toBeTruthy();
    expect(within(column("Offer")).getByText("No matches here.")).toBeTruthy();
  });

  it("lists what's due and hides a follow-up once it's done", async () => {
    render(<App />);
    const user = userEvent.setup();
    const upNext = screen.getByRole("region", { name: /^Up next/ });
    expect(within(upNext).getAllByRole("listitem")[0].textContent).toContain("Vlna Energy");
    await user.click(within(upNext).getByRole("button", { name: /^Show all/ }));
    const serverovna = within(upNext).getByText("Serverovňa").closest("li")!;
    expect(serverovna.textContent).toContain("No reply for 9 days");
    await user.click(within(serverovna).getByRole("button", { name: "I followed up" }));
    expect(within(upNext).queryByText("Serverovňa")).toBeNull();
    expect(saved().applications.find((a: { company: string }) => a.company === "Serverovňa").followedUpOn).toBe(NOW);
  });

  it("closes a long-silent application as no reply", async () => {
    render(<App />);
    const user = userEvent.setup();
    const upNext = screen.getByRole("region", { name: /^Up next/ });
    await user.click(within(upNext).getByRole("button", { name: /^Show all/ }));
    const stale = within(upNext).getByText("Čistá Linka").closest("li")!;
    await user.click(within(stale).getByRole("button", { name: "Close as no reply" }));
    expect(within(column("Closed")).getByRole("button", { name: /^Čistá Linka/ }).textContent).toContain("No reply");
  });
});

describe("stats", () => {
  it("summarises the search", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Stats" }));
    const tiles = screen.getByRole("region", { name: "Summary" });
    expect(tiles.textContent).toMatch(/Applications sent14/);
    expect(tiles.textContent).toMatch(/Heard back43%/);
    expect(screen.getByRole("img", { name: /Applications per week for the last 10 weeks, 14 in total/ })).toBeTruthy();
  });

  it("waits for the first application", async () => {
    startWith([]);
    render(<App />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Stats" }));
    expect(screen.getByText("No stats yet")).toBeTruthy();
  });
});

describe("backups", () => {
  const file = (text: string) => new File([text], "backup.json", { type: "application/json" });

  it("imports a backup over the examples without asking", async () => {
    render(<App />);
    const user = userEvent.setup();
    const backup = demoApps(NOW).slice(0, 2);
    await user.upload(screen.getByTestId("import-file"), file(toJson(backup)));
    expect(await screen.findByText("Imported 2 applications.")).toBeTruthy();
    expect(cards()).toHaveLength(2);
  });

  it("asks before replacing the user's own cards", async () => {
    startWith(
      demoApps(NOW)
        .map((a) => ({ ...a, id: `mine-${a.id}` }))
        .slice(0, 3),
    );
    render(<App />);
    const user = userEvent.setup();
    await user.upload(screen.getByTestId("import-file"), file(toJson(demoApps(NOW).slice(5, 6))));
    const question = await screen.findByRole("alertdialog");
    expect(question.textContent).toContain("replaces the 3 applications on your board");
    await user.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(cards()).toHaveLength(3);
  });

  it("explains a file it can't use", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.upload(screen.getByTestId("import-file"), file('{"format":"applyboard","applications":[{"company":"A"}]}'));
    expect((await screen.findByRole("alert")).textContent).toContain("Application 1 has no company or role.");
    expect(cards()).toHaveLength(17);
  });
});
