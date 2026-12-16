import { expect, test, type Page } from "@playwright/test";

/* More than anybody should ever need: huge boards, full storage, several windows, odd texts and clocks. */

const KEY = "applyboard:v1";
const STAGES = ["wishlist", "applied", "interview", "offer", "closed"];

const board = (count: number, notes = "") => ({
  format: "applyboard",
  version: 1,
  demo: false,
  applications: Array.from({ length: count }, (_, i) => ({
    id: `card-${i}`,
    company: `Company ${i}`,
    role: "Tester",
    stage: STAGES[i % 5],
    location: "Žilina",
    notes,
    nextStep: i % 7 ? null : { what: "Call", date: "2026-12-11", time: "09:30" },
    appliedOn: i % 5 ? "2026-11-01" : null,
    history: [{ stage: STAGES[i % 5], date: "2026-11-01" }],
    createdOn: "2026-11-01",
  })),
});

async function open(page: Page, apps: object) {
  await page.clock.setFixedTime(new Date("2026-12-10T10:00:00"));
  await page.goto("/");
  await page.locator(".card").first().waitFor();
  await page.evaluate(([key, text]) => localStorage.setItem(key, text), [KEY, JSON.stringify(apps)]);
  await page.reload();
}
const saved = (page: Page) =>
  page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!).applications as { id: string; company: string; stage: string }[],
    KEY,
  );

async function add(page: Page, company: string) {
  await page.keyboard.press("n");
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Company").fill(company);
  await dialog.getByLabel("Role").fill("Tester");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toHaveCount(0);
}

const failures = new WeakMap<Page, string[]>();
test.beforeEach(({ page }) => {
  const list: string[] = [];
  failures.set(page, list);
  page.on("pageerror", (e) => list.push(e.message));
});
test.afterEach(({ page }) => expect(failures.get(page)).toEqual([]));

test("a board of 1500 cards still works", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, board(1500));
  await expect(page.locator(".card")).toHaveCount(1500, { timeout: 30_000 });
  await add(page, "One more");
  await page.getByRole("searchbox").fill("one more");
  await expect(page.locator(".card")).toHaveCount(1);
  await page.getByRole("searchbox").fill("");
  const card = page.getByRole("button", { name: /^One more,/ });
  await card.focus();
  await page.keyboard.press("Space");
  await expect(page.locator("[id^=DndLiveRegion]")).toContainText("is over Want to apply");
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("[id^=DndLiveRegion]")).toContainText("is over Applied");
  await page.keyboard.press("Space");
  await expect.poll(async () => (await saved(page)).find((a) => a.company === "One more")?.stage).toBe("applied");
  await page.getByRole("button", { name: "Stats" }).click();
  await expect(page.locator("main")).toContainText("Applications");
  expect(await saved(page)).toHaveLength(1501);
});

test("a full storage is said out loud, and the old board stays whole", async ({ page }) => {
  await open(page, board(20));
  await page.evaluate(() => {
    let piece = "x".repeat(1_000_000);
    for (let i = 0; piece; i++) {
      try {
        localStorage.setItem(`filler-${i}`, piece);
      } catch {
        piece = piece.slice(0, piece.length >> 1);
      }
    }
  });
  await add(page, "Doesn't fit");
  await expect(page.getByRole("alert")).toContainText("aren't being saved");
  await expect(page.getByRole("button", { name: /^Doesn't fit,/ })).toBeVisible();
  expect(await saved(page)).toHaveLength(20);
  // room again: the next change saves everything
  await page.evaluate(() => Object.keys(localStorage).forEach((k) => k.startsWith("filler") && localStorage.removeItem(k)));
  await add(page, "Fits");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await saved(page)).toHaveLength(22);
});

test("cards added in turns in four windows are all there", async ({ page, context }) => {
  await open(page, board(0));
  const pages = [page];
  for (let i = 0; i < 3; i++) {
    const other = await context.newPage();
    await other.goto("/");
    pages.push(other);
  }
  for (let round = 0; round < 3; round++)
    for (const [i, window] of pages.entries()) {
      await expect(window.locator(".card")).toHaveCount(round * 4 + i);
      await add(window, `Window ${i} round ${round}`);
    }
  for (const window of pages) await expect(window.locator(".card")).toHaveCount(12);
  expect(await saved(page)).toHaveLength(12);
});

test("the longest and strangest texts don't break the page", async ({ page }) => {
  const odd = board(3);
  const texts = ["W".repeat(5000), "<img src=x onerror=alert(1)>", "👩‍👩‍👧‍👦‮مرحبا\u0000 " + "漢".repeat(400)];
  odd.applications.forEach((a, i) =>
    Object.assign(a, { company: texts[i], role: texts[i], location: texts[i], notes: texts[i] }),
  );
  await open(page, odd);
  await expect(page.locator(".card")).toHaveCount(3);
  for (const width of [1440, 360]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await page.locator(".card").first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  expect(await page.locator("img[src=x]").count()).toBe(0);
});

test("midnight and a clock set back don't change what's saved", async ({ page }) => {
  await open(page, board(10));
  const before = await saved(page);
  for (const time of ["2026-12-31T23:59:59", "2027-01-01T00:00:01", "2020-02-29T12:00:00", "2099-12-31T12:00:00"]) {
    await page.clock.setFixedTime(new Date(time));
    await page.reload();
    await expect(page.locator(".card")).toHaveCount(10);
  }
  expect(await saved(page)).toEqual(before);
});
