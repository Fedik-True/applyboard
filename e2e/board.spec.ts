import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";

// The example data is dated relative to today, so the clock is fixed to keep runs identical.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-10T10:00:00"));
  await page.goto("/");
});

const column = (page: Page, name: string) => page.getByRole("region", { name: new RegExp(`^\\d+ ${name}|^${name}`) });
const card = (scope: Page | Locator, company: string) => scope.getByRole("button", { name: new RegExp(`^${company},`) });

async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + 20);
  await page.mouse.down();
  // a few small steps first: the board waits for 6 px of movement before it starts a drag
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + 24, { steps: 4 });
  await page.mouse.move(b.x + b.width / 2, b.y + 60, { steps: 12 });
  await page.mouse.up();
}

test("dragging a card to another column moves it and survives a reload", async ({ page }) => {
  const serverovna = card(column(page, "Applied"), "Serverovňa");
  await drag(page, serverovna, column(page, "Interviewing"));

  await expect(card(column(page, "Interviewing"), "Serverovňa")).toBeVisible();
  await expect(card(column(page, "Applied"), "Serverovňa")).toHaveCount(0);

  await page.reload();
  const moved = card(column(page, "Interviewing"), "Serverovňa");
  await expect(moved).toBeVisible();
  await moved.click();
  await expect(page.getByRole("dialog").getByText("Interviewing").last()).toBeVisible();
});

test("a card can be moved with the keyboard alone", async ({ page }) => {
  const lumenfield = card(column(page, "Want to apply"), "Lumenfield");
  await lumenfield.focus();
  await page.keyboard.press("Space");
  // wait for each step to be announced: keys pressed within a millisecond get lost on a slow machine
  const announced = page.locator("[id^=DndLiveRegion]");
  await expect(announced).toContainText("Lumenfield, Junior QA engineer is over Want to apply");
  await page.keyboard.press("ArrowRight");
  await expect(announced).toContainText("is over Applied");
  await page.keyboard.press("Space");

  const moved = card(column(page, "Applied"), "Lumenfield");
  await expect(moved).toBeVisible();
  // moving it out of the wishlist dates the application
  await expect(moved).toContainText("Applied today");
});

test("Escape cancels a keyboard move", async ({ page }) => {
  await card(page, "Lumenfield").focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await expect(card(column(page, "Want to apply"), "Lumenfield")).toBeVisible();
});

test("Enter opens a card, and the changes are saved", async ({ page }) => {
  await card(page, "Ostrov Health").focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Ostrov Health" });
  await dialog.getByLabel("What").fill("Call the IT manager");
  await dialog.getByLabel("Date").fill("11.12.2026");
  await dialog.getByRole("button", { name: "Save" }).click();

  await expect(card(page, "Ostrov Health")).toContainText("Tomorrow: Call the IT manager");
  await expect(page.getByRole("region", { name: /^Up next/ })).toContainText("Call the IT manager");
});

test("a backup downloads and imports back", async ({ page }) => {
  await page.getByRole("button", { name: "Keep the examples" }).click();
  await page.getByRole("button", { name: "Backup and data" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: /Export a backup/ }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("applyboard-10.12.2026.json");
  const file = await download.path();

  await page.getByRole("button", { name: "Backup and data" }).click();
  await page.getByRole("menuitem", { name: /Delete everything/ }).click();
  await page.getByRole("button", { name: "Delete all" }).click();
  await expect(page.getByText("Jobs you've found but not applied to yet.")).toBeVisible();

  await page.getByTestId("import-file").setInputFiles(file);
  await expect(page.getByText("Imported 17 applications.")).toBeVisible();
  await expect(card(page, "Sova Labs")).toBeVisible();
});

test("shaking a card across the board doesn't break it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const box = (await card(page, "Serverovňa").boundingBox())!;
  await page.mouse.move(box.x + 50, box.y + 20);
  await page.mouse.down();
  // the same scattered path every time
  for (let i = 0; i < 160; i++) await page.mouse.move(60 + ((i * 97) % 1160), 300 + ((i * 53) % 400));
  await page.mouse.up();
  expect(errors).toEqual([]);
  await expect(page.locator(".card")).toHaveCount(17);
});

test("a card dropped under the others goes to the end of the column", async ({ page }) => {
  const offer = column(page, "Offer");
  const from = (await card(page, "Nordlake Software").boundingBox())!;
  const last = (await card(page, "Sova Labs").boundingBox())!;
  await page.mouse.move(from.x + 50, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 70, from.y + 30, { steps: 4 });
  await page.mouse.move(last.x + 60, last.y + last.height + 90, { steps: 12 });
  await page.mouse.up();
  await expect(offer.locator(".company")).toHaveText(["Sova Labs", "Nordlake Software"]);
});

test.describe("in an American browser", () => {
  test.use({ locale: "en-US", timezoneId: "America/New_York" });

  test("dates are still DD.MM.YYYY and times 24-hour", async ({ page }) => {
    await card(page, "Nordlake Software").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Time").fill("15:45");
    await expect(dialog.getByLabel("Applied on")).toHaveValue("22.11.2026");
    await expect(dialog.getByLabel("Date", { exact: true })).toHaveValue("11.12.2026");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(card(page, "Nordlake Software")).toContainText("Tomorrow, 15:45");
    for (const view of ["Board", "Stats"]) {
      await page.getByRole("button", { name: view, exact: true }).click();
      expect(await page.locator("body").innerText()).not.toMatch(/\b(AM|PM)\b|\d{1,2}\/\d{1,2}|\d{4}-\d{2}-\d{2}/);
    }
    // nothing left that the browser would format its own way
    expect(await page.locator("input[type=date], input[type=time], input[type=datetime-local]").count()).toBe(0);
  });
});

test.describe("in a Slovak browser", () => {
  test.use({ locale: "sk-SK" });

  test("the app starts in Slovak, and a switch survives a reload", async ({ page }) => {
    await expect(page.getByRole("region", { name: /^Čo ťa čaká/ })).toContainText("Poslať testovaciu úlohu");
    await page.getByRole("button", { name: "Jazyk: Slovenčina" }).click();
    await page.getByRole("menuitemradio", { name: /Deutsch/ }).click();
    await page.reload();
    await expect(page.getByRole("region", { name: /^Als Nächstes/ })).toContainText("Testaufgabe abschicken");
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
  });
});

test("a new application can be typed in right away", async ({ page }) => {
  // the shortcut works once the board is there
  await expect(card(page, "Sova Labs")).toBeVisible();
  await page.keyboard.press("n");
  await page.keyboard.type("Two words");
  await expect(page.getByRole("dialog").getByLabel("Company")).toHaveValue("Two words");
});

test("selecting text past the edge of the form doesn't close it, Escape asks first", async ({ page }) => {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New application" });
  const company = dialog.getByLabel("Company");
  await company.fill("Something long I typed");
  const input = (await company.boundingBox())!;
  const edge = (await dialog.boundingBox())!;
  await page.mouse.move(input.x + 60, input.y + 10);
  await page.mouse.down();
  await page.mouse.move(edge.x - 50, input.y + 10, { steps: 5 });
  await page.mouse.up();
  await expect(company).toHaveValue("Something long I typed");

  await page.keyboard.press("Escape");
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  // the calendar closes on its own, without taking the form along
  await dialog.getByRole("button", { name: "Open calendar" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog.getByRole("dialog")).toHaveCount(0);
  await expect(company).toHaveValue("Something long I typed");
});

test("every application added is still there after a reload", async ({ page }) => {
  await page.getByRole("button", { name: "Start my own board" }).click();
  const names = Array.from({ length: 12 }, (_, i) => `Company ${i + 1}`);
  for (const name of names) {
    await page.getByRole("button", { name: "Add", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "New application" });
    await dialog.getByLabel("Company").fill(name);
    await dialog.getByLabel("Role").fill("Tester");
    await dialog.getByLabel("Notes").fill(`Notes for ${name}`);
    await dialog.getByRole("button", { name: "Add" }).click();
    await expect(dialog).toHaveCount(0);
  }
  await page.reload();
  await expect(page.locator(".card .company")).toHaveText([...names].reverse());
  await card(page, "Company 7").click();
  await expect(page.getByRole("dialog").getByLabel("Notes")).toHaveValue("Notes for Company 7");
});

test("reloading with something half typed asks first", async ({ page }) => {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.keyboard.type("Half");
  const asked = page.waitForEvent("dialog");
  const reload = page.reload();
  const question = await asked;
  expect(question.type()).toBe("beforeunload");
  await question.accept();
  await reload;
});

test("planned steps download as a calendar file", async ({ page }) => {
  await page.getByRole("button", { name: "Backup and data" }).click();
  const [all] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: /Export planned steps/ }).click(),
  ]);
  expect(all.suggestedFilename()).toBe("applyboard-10.12.2026.ics");
  expect((await readFile(await all.path(), "utf8")).match(/BEGIN:VEVENT/g)).toHaveLength(4);

  await card(page, "Nordlake Software").click();
  const [one] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Add to calendar" }).click()]);
  expect(await readFile(await one.path(), "utf8")).toContain("DTSTART:20261211T100000");
});

test("the stats chart answers on hover", async ({ page }) => {
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  const chart = page.getByRole("img", { name: /Applications per week/ });
  const box = (await chart.boundingBox())!;
  await page.mouse.move(box.x + box.width - 30, box.y + box.height / 2);
  await expect(page.locator(".tooltip")).toContainText("This week");
  await expect(page.locator(".tooltip")).toContainText("2 applications");
});

test("works on a phone @phone", async ({ page }) => {
  const board = page.locator(".board");
  const width = await board.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(width.scroll).toBeGreaterThan(width.client);
  // nothing else on the page is wider than the screen
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  for (const language of ["SK", "CZ", "DE", "EN"]) {
    await page.locator(".lang-menu > button").click();
    expect(await overflow(), `${language}, open list`).toBeLessThanOrEqual(0);
    await page.getByRole("menuitemradio", { name: new RegExp(`^${language},`) }).click();
    for (const tab of [1, 0]) {
      await page.locator(".tabs button").nth(tab).click();
      expect(await overflow(), `${language}, tab ${tab}`).toBeLessThanOrEqual(0);
    }
  }

  await page.getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New application" });
  await dialog.getByLabel("Company").fill("Mobile Test");
  await dialog.getByLabel("Role").fill("Tester");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(card(page, "Mobile Test")).toBeVisible();
});

/** Stands in for the local helper, so the tests neither read job sites nor spend anybody's plan. */
async function fakeHelper(page: Page, events: object[]) {
  const requests: { skip: string[]; criteria: object }[] = [];
  await page.route("**/api/jobs/status", (route) => route.fulfill({ json: { helper: "applyboard" } }));
  await page.route("**/api/jobs/ai?*", (route) => route.fulfill({ json: { problem: null, platform: "linux" } }));
  await page.route("**/api/jobs/search", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ contentType: "application/x-ndjson", body: events.map((e) => `${JSON.stringify(e)}\n`).join("") });
  });
  return requests;
}

for (const layout of ["", " @phone"]) {
  test(`job search fills the wishlist, remembers what to look for and doesn't repeat itself${layout}`, async ({ page }) => {
    const offer = {
      company: "Testovna",
      role: "QA tester",
      location: "Trnava",
      salary: "1 700 €",
      contact: "",
      summary: "Manual tests.",
      url: "https://www.profesia.sk/praca/testovna/O1",
      posted: "2026-12-01",
      source: "Profesia.sk",
    };
    const plan = {
      placeKnown: true,
      anywhere: false,
      centerCountry: "sk",
      terms: { sk: ["tester"], cz: ["tester"] },
      titleWords: ["tester"],
      towns: { sk: [{ name: "Trnava", region: "Trnavský kraj" }], cz: [] },
    };
    const portals = [{ name: "Profesia.sk", status: "ok", ads: 9 }];
    const requests = await fakeHelper(page, [{ type: "done", offers: [offer], rejected: [], plan, portals }]);
    await page.reload();

    await page.getByRole("button", { name: "Find jobs" }).click();
    const dialog = page.getByRole("dialog", { name: "Find jobs" });
    await expect(dialog.getByLabel("What job")).toBeFocused();
    await dialog.getByLabel("What job").fill("tester");
    await dialog.getByRole("textbox", { name: "Where" }).fill("Trnava");
    await dialog.getByRole("button", { name: "Search" }).click();
    await expect(dialog).toBeHidden();
    await expect(card(column(page, "Want to apply"), "Testovna")).toBeVisible();

    await page.reload();
    await expect(page.getByText(/Last search 10\.12\.2026 10:00: 1 new offer\./)).toBeVisible();
    await page.getByRole("button", { name: "Refresh offers" }).click();
    await expect(page.getByText("No new offers this time.")).toBeVisible();
    await expect(card(page, "Testovna")).toHaveCount(1);
    expect(requests[1].criteria).toMatchObject({ position: "tester", location: "Trnava", distance: 30 });
    expect(requests[1].skip).toContain("profesia.sk/praca/testovna/o1");

    // the real ad is one click away
    await card(page, "Testovna").click();
    await expect(page.getByRole("dialog").getByLabel("Job posting")).toHaveValue(offer.url);
  });
}

test("the helper refuses requests from other websites", async ({ page, request }) => {
  // the real one this time: it has to say no before it starts anything
  const { origin } = new URL(page.url());
  const own = { "x-applyboard": "1", "content-type": "application/json" };
  expect((await request.get(`${origin}/api/jobs/status`, { headers: own })).status()).toBe(200);
  expect((await request.get(`${origin}/api/jobs/status`)).status()).toBe(403);
  for (const headers of [{ ...own, origin: "https://evil.example" }, { "content-type": "application/json" }]) {
    expect((await request.post(`${origin}/api/jobs/search`, { headers, data: {} })).status()).toBe(403);
  }
});

test("dark and light can be switched by hand, and the choice stays", async ({ page }) => {
  const paper = () => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  const [light, dark] = ["rgb(241, 237, 227)", "rgb(18, 17, 13)"];
  // like the system until somebody chooses
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(paper).toBe(dark);
  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect.poll(paper).toBe(light);
  await page.reload();
  expect(await paper()).toBe(light);
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await page.emulateMedia({ colorScheme: "light" });
  expect(await paper()).toBe(dark);
});
