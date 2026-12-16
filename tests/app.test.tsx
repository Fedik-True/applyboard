import { act, fireEvent, render as renderBare, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { I18nProvider } from "../src/i18n";
import { demoApps } from "../src/demo";
import { toJson } from "../src/logic/io";
import { serialize, STORAGE_KEY } from "../src/logic/storage";

// Thursday 10 December 2026, mid-morning; only Date is faked, timers stay real
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 10, 10, 0));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const NOW = "2026-12-10";
const render = (ui: React.ReactElement) => renderBare(ui, { wrapper: I18nProvider });
const column = (name: string) => screen.getByRole("region", { name: new RegExp(`^${name}`) });
const cards = () => screen.queryAllByRole("button").filter((b) => b.getAttribute("aria-roledescription") === "application card");
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");

function startWith(apps = demoApps(NOW, "en").slice(0, 4), demo = false) {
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

describe("one-click changes", () => {
  const upNext = () => screen.getByRole("region", { name: /^Up next/ });

  it("finishes today's step and puts it back on Undo", async () => {
    render(<App />);
    const user = userEvent.setup();
    const row = within(upNext()).getByText("Vlna Energy").closest("li")!;
    await user.click(within(row).getByRole("button", { name: "Done" }));
    expect(within(upNext()).queryByText("Vlna Energy")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(within(upNext()).getByText("Vlna Energy")).toBeTruthy();
  });

  it("reopens a card closed as no reply by mistake", async () => {
    render(<App />);
    const user = userEvent.setup();
    const before = saved();
    await user.click(within(upNext()).getByRole("button", { name: /^Show all/ }));
    await user.click(within(upNext()).getByRole("button", { name: "Close as no reply" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(saved()).toEqual(before);
  });
});

describe("the editor", () => {
  const openNew = async () => {
    startWith();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: "Add to Applied" }));
    return { user, dialog: screen.getByRole("dialog", { name: "New application" }) };
  };

  it("tidies up dates and times as they're typed, and rejects impossible ones", async () => {
    const { user, dialog } = await openNew();
    const form = within(dialog);
    await user.type(form.getByLabelText("Company"), "Acme");
    await user.type(form.getByLabelText("Role"), "Tester");
    await user.type(form.getByLabelText("Applied on"), "1.12.2027");
    await user.type(form.getByLabelText("Date"), "31.2.2027");
    await user.type(form.getByLabelText("Time (optional)"), "2:30 PM");
    await user.click(form.getByRole("button", { name: "Add" }));
    expect(form.getByText("That day hasn't come yet")).toBeTruthy();
    expect(form.getByText("Use a real date, like 24.12.2026")).toBeTruthy();
    expect(form.getByText("Use 24-hour time, like 14:30")).toBeTruthy();

    for (const [label, typed, shown] of [
      ["Applied on", "1.12.2026", "01.12.2026"],
      ["Date", "15/12/2026", "15.12.2026"],
      ["Time (optional)", "930", "09:30"],
    ]) {
      const input = form.getByLabelText<HTMLInputElement>(label);
      await user.clear(input);
      await user.type(input, typed);
      await user.tab();
      expect(input.value).toBe(shown);
    }
    await user.click(form.getByRole("button", { name: "Add" }));
    expect(saved().applications[0]).toMatchObject({
      appliedOn: "2026-12-01",
      nextStep: { what: "Next step", date: "2026-12-15", time: "09:30" },
    });
  });

  it("picks a date from the calendar, but not one in the future for a sent application", async () => {
    const { user, dialog } = await openNew();
    const form = within(dialog);
    await user.click(form.getAllByRole("button", { name: "Open calendar" })[0]);
    const calendar = within(form.getByRole("dialog", { name: "December 2026" }));
    await user.click(calendar.getByRole("button", { name: "11.12.2026" }));
    expect(form.getByLabelText<HTMLInputElement>("Applied on").value).toBe("");
    await user.keyboard("{ArrowUp}{PageUp}{Enter}");
    expect(form.getByLabelText<HTMLInputElement>("Applied on").value).toBe("03.11.2026");
    expect(form.queryByRole("dialog")).toBeNull();
  });

  it("points out a company that's already on the board", async () => {
    const { user, dialog } = await openNew();
    await user.type(within(dialog).getByLabelText("Company"), "sova labs");
    expect(within(dialog).getByText("Already on your board: Junior Python developer (Offer)")).toBeTruthy();
  });

  it("asks before Escape throws away changes", async () => {
    const { user, dialog } = await openNew();
    await user.type(within(dialog).getByLabelText("Company"), "Draft");
    const escape = () => fireEvent(dialog, new Event("cancel", { cancelable: true }));
    escape();
    expect(within(dialog).getByText("Discard your changes?")).toBeTruthy();
    await user.click(within(dialog).getByRole("button", { name: "Keep editing" }));
    expect(within(dialog).getByLabelText<HTMLInputElement>("Company").value).toBe("Draft");
    escape();
    await user.type(within(dialog).getByLabelText("Role"), "Tester");
    expect(within(dialog).queryByText("Discard your changes?")).toBeNull();
    escape();
    await user.click(within(dialog).getByRole("button", { name: "Discard" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks once when the desktop window is being closed over something typed", async () => {
    startWith();
    const user = userEvent.setup();
    render(<App />);
    const close = () => {
      let mayClose = true;
      act(() => void (mayClose = window.dispatchEvent(new Event("applyboard:close", { cancelable: true }))));
      return mayClose;
    };
    expect(close()).toBe(true);
    await user.keyboard("n");
    expect(close()).toBe(true);
    await user.type(screen.getByLabelText("Company"), "Lumen");
    expect(close()).toBe(false);
    expect(screen.getByRole("alert").textContent).toContain("Discard");
    expect(close()).toBe(true);
    await user.type(screen.getByLabelText("Company"), "field");
    expect(close()).toBe(false);
  });

  it("stamps a note with the date and time", async () => {
    startWith();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^Vlna Energy/ }));
    await user.click(screen.getByRole("button", { name: "New dated note" }));
    expect(screen.getByLabelText<HTMLTextAreaElement>("Notes").value).toBe(
      "Test task: automate an invoice inbox. Two days for it.\n\n10.12.2026 10:00 – ",
    );
  });

  it("takes an emptied application date as today, as the hint says", async () => {
    startWith();
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole("button", { name: /^Ostrov Health/ }));
    await user.clear(screen.getByLabelText("Applied on"));
    expect(screen.getByText("Leave empty for today")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saved().applications.find((a: { company: string }) => a.company === "Ostrov Health").appliedOn).toBe(NOW);
  });
});

describe("languages", () => {
  const flag = () => screen.getByRole("button", { name: /^(Language|Jazyk|Sprache): / });
  const pick = async (user: ReturnType<typeof userEvent.setup>, name: RegExp) => {
    await user.click(flag());
    await user.click(screen.getByRole("menuitemradio", { name }));
  };

  it.each([
    [/Slovenčina/, "sk", "Čo ťa čaká", "Poslať testovaciu úlohu", "Štatistiky"],
    [/Čeština/, "cs", "Co tě čeká", "Poslat testovací úkol", "Statistiky"],
    [/Deutsch/, "de", "Als Nächstes", "Testaufgabe abschicken", "Statistik"],
  ])("switches everything to %s and remembers it", async (language, code, upNext, step, stats) => {
    const { unmount } = render(<App />);
    const user = userEvent.setup();
    await pick(user, language);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.getByRole("region", { name: new RegExp(`^${upNext}`) }).textContent).toContain(step);
    expect(screen.getByRole("button", { name: stats })).toBeTruthy();
    expect(document.documentElement.lang).toBe(code);
    unmount();

    render(<App />);
    expect(flag().getAttribute("aria-label")).toMatch(language);
    await pick(user, /English/);
    expect(screen.getByRole("region", { name: /^Up next/ }).textContent).toContain("Send the test task");
  });

  it("shows one flag, and the list only after a click", async () => {
    render(<App />);
    const user = userEvent.setup();
    expect(flag().querySelectorAll("svg")).toHaveLength(1);
    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
    await user.click(flag());
    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual(["SK", "CZ", "DE", "EN"]);
    await user.click(screen.getByRole("heading", { name: "applyboard" }));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("works with the keyboard alone", async () => {
    render(<App />);
    const user = userEvent.setup();
    flag().focus();
    await user.keyboard("{Enter}");
    expect(document.activeElement?.textContent).toBe("EN");
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(flag());
    await user.keyboard("{Enter}{ArrowDown}{Enter}");
    expect(document.documentElement.lang).toBe("sk");
    expect(document.activeElement).toBe(flag());
  });

  it("puts the flag to the left of the search", () => {
    render(<App />);
    const order = flag().compareDocumentPosition(screen.getByRole("searchbox"));
    expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("when storage misbehaves", () => {
  it("says so when changes can't be saved", async () => {
    startWith();
    render(<App />);
    expect(screen.queryByText("Your changes aren't being saved.")).toBeNull();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Vlna Energy/ }));
    await user.type(screen.getByLabelText("Notes"), "!");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText("Your changes aren't being saved.")).toBeTruthy();
  });

  it("offers the old copy when the saved board can't be read", () => {
    localStorage.setItem(STORAGE_KEY, "{broken");
    render(<App />);
    expect(screen.getByRole("button", { name: "Download the old copy" })).toBeTruthy();
    expect(localStorage.getItem(`${STORAGE_KEY}:unreadable`)).toBe("{broken");
  });

  it("ignores something unreadable coming from another tab", () => {
    startWith();
    render(<App />);
    localStorage.setItem(STORAGE_KEY, "{broken");
    fireEvent(window, new StorageEvent("storage", { key: STORAGE_KEY }));
    expect(cards()).toHaveLength(4);
  });

  it.each(["storage", "focus", "pageshow"])("picks up a change from another tab on %s", (event) => {
    startWith();
    render(<App />);
    startWith(demoApps(NOW, "en").slice(0, 6));
    fireEvent(window, new Event(event));
    expect(cards()).toHaveLength(6);
  });

  it("doesn't go back to the old board when the new one couldn't be saved", async () => {
    startWith();
    render(<App />);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Add to Applied" }));
    await user.type(screen.getByLabelText("Company"), "Unsaved");
    await user.type(screen.getByLabelText("Role"), "Tester");
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add" }));
    fireEvent(window, new Event("focus"));
    expect(cards()).toHaveLength(5);
  });
});

describe("the keyboard", () => {
  it("jumps to the search with / from the stats too", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Stats" }));
    await user.keyboard("/");
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
  });

  it("walks the menu past the items that are switched off", async () => {
    startWith([]);
    render(<App />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Backup and data" }));
    expect(document.activeElement?.textContent).toBe("Import a backup…");
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Show the example data");
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement?.textContent).toBe("Import a backup…");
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
    const backup = demoApps(NOW, "en").slice(0, 2);
    await user.upload(screen.getByTestId("import-file"), file(toJson(backup)));
    expect(await screen.findByText("Imported 2 applications.")).toBeTruthy();
    expect(cards()).toHaveLength(2);
  });

  it("asks before replacing the user's own cards", async () => {
    startWith(
      demoApps(NOW, "en")
        .map((a) => ({ ...a, id: `mine-${a.id}` }))
        .slice(0, 3),
    );
    render(<App />);
    const user = userEvent.setup();
    await user.upload(screen.getByTestId("import-file"), file(toJson(demoApps(NOW, "en").slice(5, 6))));
    const question = await screen.findByRole("alertdialog");
    expect(question.textContent).toContain("replaces the 3 applications on your board");
    await user.click(within(question).getByRole("button", { name: "Cancel" }));
    expect(cards()).toHaveLength(3);
  });

  it("can take an import back", async () => {
    const mine = demoApps(NOW, "en")
      .slice(0, 3)
      .map((a) => ({ ...a, id: `mine-${a.id}` }));
    startWith(mine);
    render(<App />);
    const user = userEvent.setup();
    await user.upload(screen.getByTestId("import-file"), file(toJson(demoApps(NOW, "en").slice(5, 6))));
    await user.click(await screen.findByRole("button", { name: "Import" }));
    expect(cards()).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(saved().applications).toEqual(mine);
  });

  it("explains a file it can't use", async () => {
    render(<App />);
    const user = userEvent.setup();
    await user.upload(screen.getByTestId("import-file"), file('{"format":"applyboard","applications":[{"company":"A"}]}'));
    expect((await screen.findByRole("alert")).textContent).toContain("Application 1 has no company or role.");
    expect(cards()).toHaveLength(17);
  });
});
