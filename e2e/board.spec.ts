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
  await page.keyboard.press("ArrowRight");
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
  await dialog.getByLabel("Date").fill("2026-12-11");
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
  expect(download.suggestedFilename()).toBe("applyboard-2026-12-10.json");
  const file = await download.path();

  await page.getByRole("button", { name: "Backup and data" }).click();
  await page.getByRole("menuitem", { name: /Delete everything/ }).click();
  await page.getByRole("button", { name: "Delete all" }).click();
  await expect(page.getByText("Jobs you've found but not applied to yet.")).toBeVisible();

  await page.getByTestId("import-file").setInputFiles(file);
  await expect(page.getByText("Imported 17 applications.")).toBeVisible();
  await expect(card(page, "Sova Labs")).toBeVisible();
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
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByRole("button", { name: "Add", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "New application" });
  await dialog.getByLabel("Company").fill("Mobile Test");
  await dialog.getByLabel("Role").fill("Tester");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(card(page, "Mobile Test")).toBeVisible();
});
