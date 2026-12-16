import { act, render as renderBare, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { demoApps } from "../src/demo";
import { I18nProvider } from "../src/i18n";
import { loadSearch, saveSearch, type Offer, type Plan, type SearchEvent, type SearchRequest } from "../src/logic/jobSearch";
import { serialize, STORAGE_KEY } from "../src/logic/storage";

const plan: Plan = {
  placeKnown: true,
  anywhere: false,
  centerCountry: "sk",
  terms: { sk: ["tester"], cz: ["tester"] },
  titleWords: ["tester"],
  towns: { sk: [{ name: "Trnava", region: "Trnavský kraj" }], cz: [] },
};
const offer = (n: number): Offer => ({
  company: `Firma ${n}`,
  role: "Tester",
  location: "Trnava",
  salary: "1 500 €",
  contact: "Jana",
  summary: "Testing.",
  url: `https://www.profesia.sk/praca/firma/O${n}`,
  source: "Profesia.sk",
  posted: "2026-12-01",
});
const done = (offers: Offer[], rejected: string[] = []): SearchEvent => ({
  type: "done",
  offers,
  rejected,
  plan,
  portals: [
    { name: "Profesia.sk", status: "ok", ads: 12 },
    { name: "Pretlak", status: "unavailable", ads: 0 },
  ],
});

/** A helper the test talks for: `say` sends an event to the page, `end` closes the connection. */
let helper: { request: SearchRequest; signal: AbortSignal; say: (event: SearchEvent) => Promise<void>; end: () => Promise<void> };
let present = true;
/** What's wrong with each assistant on this computer, and the terminals opened for signing in. */
let problems: Record<string, string | null> = {};
let logins: string[] = [];

beforeEach(() => {
  present = true;
  problems = { claude: null, gemini: null, codex: null };
  logins = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!present) return new Response("<html>", { status: 200 });
    if (url.endsWith("/status")) return Response.json({ helper: "applyboard" });
    const name = url.split("name=")[1];
    if (url.includes("/ai?")) return Response.json({ problem: problems[name], platform: "linux" });
    if (url.includes("/login?")) return (logins.push(name), Response.json({ opened: true }));
    if (url.endsWith("/cancel")) return Response.json({});
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    const push = (text: string) => controller.enqueue(new TextEncoder().encode(text));
    helper = {
      request: JSON.parse(init!.body as string) as SearchRequest,
      signal: init!.signal!,
      // in two pieces, cut in the middle, as a network may deliver it
      say: (event) =>
        act(async () => {
          const line = `${JSON.stringify(event)}\n`;
          push(line.slice(0, 20));
          push(line.slice(20));
          await new Promise((resolve) => setTimeout(resolve, 20));
        }),
      end: () =>
        act(async () => {
          controller.close();
          await new Promise((resolve) => setTimeout(resolve, 20));
        }),
    };
    return new Response(body, { status: 200 });
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  localStorage.setItem(STORAGE_KEY, serialize({ apps: demoApps("2026-12-10", "en").slice(0, 2), demo: false, deleted: null }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const open = async () => {
  renderBare(<App />, { wrapper: I18nProvider });
  return { user: userEvent.setup(), find: await screen.findByRole("button", { name: "Find jobs" }) };
};
const refresh = () => screen.getByRole("button", { name: "Refresh offers" }) as HTMLButtonElement;
const wishlist = () => screen.getByRole("region", { name: /^Want to apply/ });
const apps = () =>
  JSON.parse(localStorage.getItem(STORAGE_KEY)!).applications as { company: string; stage: string; url: string }[];

async function search() {
  const { user, find } = await open();
  await user.click(find);
  const dialog = screen.getByRole("dialog", { name: "Find jobs" });
  await user.type(within(dialog).getByLabelText("What job"), "tester");
  await user.type(within(dialog).getByRole("textbox", { name: "Where" }), "Trnava");
  await user.selectOptions(within(dialog).getByLabelText("Distance from there"), "50");
  await user.click(within(dialog).getByRole("button", { name: "Search" }));
  return user;
}

describe("finding jobs", () => {
  it("isn't offered where there's no helper, like on the public demo", async () => {
    present = false;
    renderBare(<App />, { wrapper: I18nProvider });
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByRole("button", { name: "Find jobs" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Refresh offers" })).toBeNull();
  });

  it("asks for a job and a place first", async () => {
    const { user, find } = await open();
    expect(refresh().disabled).toBe(true);
    await user.click(find);
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Search" }));
    expect(within(dialog).getByText("What job are you looking for?")).toBeTruthy();
    expect(within(dialog).getByText("Fill in a place, or tick remote work.")).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByLabelText(/^What job/));
    // remote work needs no place
    await user.click(within(dialog).getByRole("checkbox"));
    expect(within(dialog).queryByText("Fill in a place, or tick remote work.")).toBeNull();
  });

  it("puts what it found into the first column, filled in, and can take it back", async () => {
    const user = await search();
    expect(helper.request).toMatchObject({
      criteria: { position: "tester", location: "Trnava", distance: 50 },
      lang: "en",
      plan: null,
    });
    await helper.say({ type: "phase", phase: "portals", portals: 34 });
    expect(screen.getByText("Reading job sites…")).toBeTruthy();
    await helper.say({ type: "portal", report: { name: "Profesia.sk", status: "ok", ads: 12 } });
    expect(screen.getByText("1 of 34")).toBeTruthy();
    await helper.say(done([offer(1), offer(2)], ["site.sk/bad"]));

    expect(within(wishlist()).getByText("Firma 1")).toBeTruthy();
    expect(apps().slice(0, 2)).toMatchObject([
      {
        company: "Firma 1",
        stage: "wishlist",
        source: "Profesia.sk",
        salary: "1 500 €",
        contact: "Jana",
        url: offer(1).url,
        notes: "Testing.\n\nAd published 01.12.2026.",
      },
      { company: "Firma 2", stage: "wishlist" },
    ]);
    expect(screen.getByText(/Last search \d\d\.\d\d\.\d{4} \d\d:\d\d: 2 new offers\./)).toBeTruthy();
    expect(screen.getByText(/1 site not available this time:/)).toBeTruthy();

    await user.click(within(screen.getByText(/Added 2 offers/)).getByRole("button", { name: "Undo" }));
    expect(apps()).toHaveLength(2);
    expect(within(wishlist()).queryByText("Firma 1")).toBeNull();
    // taken back, so a refresh may bring them again; what Claude turned down stays out
    expect(loadSearch()!.skip).toEqual(["site.sk/bad"]);
  });

  it("refreshes with what was saved and leaves out what's already there", async () => {
    const criteria = { position: "tester", location: "Trnava", distance: 30, remote: false, wishes: "", limit: 15 };
    saveSearch({ criteria, plan, skip: ["profesia.sk/praca/firma/o7"], last: null });
    const { user } = await open();
    expect(screen.getByText("tester")).toBeTruthy();
    await user.click(refresh());
    expect(helper.request).toMatchObject({ criteria, plan, skip: ["profesia.sk/praca/firma/o7"] });
    await helper.say(done([offer(1)]));
    expect(apps()).toHaveLength(3);

    await user.click(refresh());
    expect(helper.request.skip).toEqual(["profesia.sk/praca/firma/o7", "profesia.sk/praca/firma/o1"]);
    expect(helper.request.board[0]).toEqual({ company: "Firma 1", role: "Tester" });
    // even if the helper sent it again
    await helper.say(done([offer(1)]));
    expect(apps()).toHaveLength(3);
    expect(screen.getByText("No new offers this time.")).toBeTruthy();
  });

  it("doesn't offer again what was deleted", async () => {
    const criteria = { position: "tester", location: "Trnava", distance: 30, remote: false, wishes: "", limit: 15 };
    saveSearch({ criteria, plan, skip: [], last: null });
    const { user } = await open();
    await user.click(refresh());
    await helper.say(done([offer(1)]));
    await user.click(within(wishlist()).getByRole("button", { name: /^Firma 1,/ }));
    await user.click(screen.getByRole("button", { name: "Delete" }));
    const confirm = screen.queryAllByRole("button", { name: /^(Yes|Delete)/ });
    if (apps().length === 3) await user.click(confirm[0]);
    expect(apps()).toHaveLength(2);
    await user.click(refresh());
    expect(helper.request.skip).toContain("profesia.sk/praca/firma/o1");
  });

  it("goes on while looking at the stats, and can be cancelled", async () => {
    const user = await search();
    await helper.say({ type: "phase", phase: "choose", ads: 120 });
    expect(screen.getByText("Claude is choosing from 120 ads…")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Stats" }));
    await user.click(screen.getByRole("button", { name: "Board" }));
    expect(screen.getByText("Claude is choosing from 120 ads…")).toBeTruthy();
    expect(helper.signal.aborted).toBe(false);

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(helper.signal.aborted).toBe(true);
    await helper.say(done([offer(1)]));
    expect(apps()).toHaveLength(2);
    // what was typed in stays, so the search can be repeated with one click
    expect(refresh().disabled).toBe(false);
  });

  it("explains a failure and lets you try again", async () => {
    const user = await search();
    await helper.say({ type: "error", error: "limit" });
    expect(screen.getByRole("alert").textContent).toMatch(/reached its limit/);
    await user.click(refresh());
    expect(screen.queryByRole("alert")).toBeNull();
    // the helper disappears in the middle
    await helper.end();
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/lost its helper/));
    expect(apps()).toHaveLength(2);
  });

  it("lets you choose the AI, opens the sign-in if it's needed, and searches with it", async () => {
    problems.codex = "signed-out";
    const { user, find } = await open();
    await user.click(find);
    const dialog = screen.getByRole("dialog", { name: "Find jobs" });
    const choice = (name: RegExp) => within(dialog).getByRole("radio", { name }) as HTMLInputElement;
    expect(choice(/^Claude/).checked).toBe(true);
    expect(await within(dialog).findByText(/Claude is signed in/)).toBeTruthy();
    expect(logins).toEqual([]);

    await user.click(choice(/^Codex/));
    expect(await within(dialog).findByText("A terminal has opened with the sign-in.")).toBeTruthy();
    expect(within(dialog).getByText("codex login")).toBeTruthy();
    expect(within(dialog).getByText(/free ChatGPT account is enough/)).toBeTruthy();
    expect(logins).toEqual(["codex"]);

    // one that's signed in needs no terminal
    await user.click(choice(/^Gemini/));
    expect(await within(dialog).findByText(/Gemini is signed in/)).toBeTruthy();
    expect(logins).toEqual(["codex"]);

    await user.type(within(dialog).getByLabelText("What job"), "tester");
    await user.type(within(dialog).getByRole("textbox", { name: "Where" }), "Trnava");
    await user.click(within(dialog).getByRole("button", { name: "Search" }));
    expect(helper.request.ai).toBe("gemini");
    await helper.say({ type: "phase", phase: "choose", ads: 7 });
    expect(screen.getByText("Gemini is choosing from 7 ads…")).toBeTruthy();
    // remembered on this computer for the next time
    expect(localStorage.getItem("applyboard:ai")).toBe("gemini");
  });

  it("shows how to install an AI that isn't there, without opening anything", async () => {
    problems.gemini = "ai-missing";
    const { user, find } = await open();
    await user.click(find);
    await user.click(screen.getByRole("radio", { name: /^Gemini/ }));
    expect(await screen.findByText("curl -fsSL https://antigravity.google/cli/install.sh | bash")).toBeTruthy();
    expect(logins).toEqual([]);
  });
});
