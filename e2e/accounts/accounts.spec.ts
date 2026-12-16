import { execFileSync } from "node:child_process";
import { expect, test, type Browser, type Page } from "@playwright/test";

const sql = (query: string) =>
  execFileSync("docker", ["exec", "supabase_db_applyboard", "psql", "-U", "postgres", "-tAc", query], {
    encoding: "utf8",
  }).trim();
const invite = (email = "") => sql(`select private.new_invite(${email && `'${email}'`})`);

const PASSWORD = "only-for-this-test";
const newEmail = () => `test-${crypto.randomUUID()}@example.test`;

/** Another computer: nothing stored, and no Claude helper unless a test adds one. */
async function device(browser: Browser, claude?: { problem: string | null }): Promise<Page> {
  const page = await (await browser.newContext({ locale: "en" })).newPage();
  await page.route("**/api/jobs/status", (route) => (claude ? route.fulfill({ json: { helper: "applyboard" } }) : route.abort()));
  await page.route("**/api/jobs/ai?*", (route) => route.fulfill({ json: { ...claude, platform: "linux" } }));
  await page.goto("/");
  return page;
}

async function register(page: Page, email: string, code = invite()) {
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Invitation code").fill(code);
  await page.getByRole("button", { name: "Create account" }).click();
}

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("dialog").getByRole("button", { name: "Sign in" }).click();
}

const account = (page: Page, email: string) => page.getByRole("button", { name: `Account: ${email}` });

async function add(page: Page, company: string) {
  await page.getByRole("button", { name: "Add" }).first().click();
  await page.getByLabel("Company").fill(company);
  await page.getByLabel("Role").fill("Tester");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Add|Save/ })
    .last()
    .click();
}

/** Waits until everything is on the server. */
async function saved(page: Page, email: string) {
  await account(page, email).click();
  await expect(page.getByText("Everything is saved in your account")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).last().click();
}

/** Coming back to the window looks for news. */
const comeBack = (page: Page) => page.evaluate(() => window.dispatchEvent(new Event("focus")));

test("what's added on one computer is on the other, and the other way round", async ({ browser }) => {
  const email = newEmail();
  const pc = await device(browser);
  await register(pc, email);
  await expect(account(pc, email)).toBeVisible();
  await expect(pc.locator(".card")).toHaveCount(0); // the examples stay outside
  await add(pc, "Sova Labs");
  await saved(pc, email);

  const laptop = await device(browser);
  await signIn(laptop, email);
  await expect(laptop.locator(".card")).toHaveCount(1);
  await add(laptop, "Nordlake");
  await saved(laptop, email);
  await comeBack(pc);
  await expect(pc.locator(".card")).toHaveCount(2);
});

test("works without a connection and catches up", async ({ browser }) => {
  const email = newEmail();
  const pc = await device(browser);
  await register(pc, email);
  await add(pc, "First");
  await saved(pc, email);
  await pc.context().setOffline(true);
  await add(pc, "Offline one");
  await account(pc, email).click();
  await pc.getByRole("button", { name: "Sync now" }).click();
  await expect(pc.getByText("The server can't be reached")).toBeVisible();
  await pc.getByRole("dialog").getByRole("button", { name: "Close" }).last().click();
  await pc.context().setOffline(false);
  await saved(pc, email);

  const laptop = await device(browser);
  await signIn(laptop, email);
  await expect(laptop.locator(".card")).toHaveCount(2);
});

test("offers to take along cards from before signing in, once", async ({ browser }) => {
  const email = newEmail();
  const pc = await device(browser);
  await pc.getByRole("button", { name: "Start my own board" }).click();
  await add(pc, "Earlier one");
  await register(pc, email);
  await pc.getByRole("button", { name: "Add to account" }).click();
  await expect(pc.locator(".card")).toHaveCount(1);
  await saved(pc, email);
  await pc.reload();
  await expect(pc.locator(".card")).toHaveCount(1);
  await expect(pc.getByRole("button", { name: "Add to account" })).toHaveCount(0);

  // signing out leaves nothing of the account behind
  await account(pc, email).click();
  await pc.getByRole("button", { name: "Sign out" }).click();
  await expect(pc.getByRole("button", { name: "Sign in" })).toBeVisible();
  await expect(pc.getByText("Earlier one")).toHaveCount(0);
  expect(await pc.evaluate(() => JSON.stringify(localStorage))).not.toContain("Earlier one");
  await signIn(pc, email);
  await expect(pc.getByText("Earlier one")).toBeVisible();
});

test("two people on one computer don't see each other's cards", async ({ browser }) => {
  const [anna, boris] = [newEmail(), newEmail()];
  const pc = await device(browser);
  await register(pc, anna);
  await add(pc, "Anna's job");
  await saved(pc, anna);
  await account(pc, anna).click();
  await pc.getByRole("button", { name: "Sign out" }).click();
  await register(pc, boris);
  await expect(account(pc, boris)).toBeVisible();
  await saved(pc, boris);
  await expect(pc.locator(".card")).toHaveCount(0);
});

test("says what's wrong", async ({ browser }) => {
  const email = newEmail();
  const page = await device(browser);
  await register(page, email, "AAAA-BBBB-CCCC");
  await expect(page.getByRole("alert")).toContainText("This code isn't valid");
  await page.getByRole("button", { name: "I have an account" }).click();
  await page.getByLabel("Password").fill("whatever-it-is");
  await page.getByRole("dialog").getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toContainText("isn't right");
});

test("a forgotten password, a changed one, and the end of the account", async ({ browser }) => {
  const email = newEmail();
  const page = await device(browser);
  await register(page, email);
  await account(page, email).click();
  await page.getByRole("button", { name: "Change password" }).click();
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByRole("textbox", { name: "New password" }).fill("second-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed.")).toBeVisible();

  const other = await device(browser);
  await other.getByRole("button", { name: "Sign in" }).click();
  await other.getByRole("button", { name: "I forgot my password" }).click();
  await other.getByLabel("E-mail").fill(email);
  await other.getByRole("textbox", { name: "New password" }).fill("third-password");
  await other.getByLabel("Invitation code").fill(invite(email));
  await other.getByRole("button", { name: "Set a new password" }).click();
  await account(other, email).click();
  await other.getByRole("button", { name: "Delete account" }).click();
  await other.getByLabel("Current password").fill("third-password");
  await other.getByRole("button", { name: "Delete account" }).click();
  await expect(other.getByRole("button", { name: "Sign in" })).toBeVisible();
  expect(sql(`select count(*) from auth.users where email = '${email}'`)).toBe("0");
});

test("after signing in checks Claude and shows how to sign in to it", async ({ browser }) => {
  const claude: { problem: string | null } = { problem: "signed-out" };
  const page = await device(browser, claude);
  await register(page, newEmail());
  const dialog = page.getByRole("dialog", { name: "Connect Claude" });
  await expect(dialog.getByText("claude auth login")).toBeVisible();
  let opened = 0;
  await page.route("**/api/jobs/login?*", (route) => (opened++, route.fulfill({ json: { opened: true } })));
  await dialog.getByRole("button", { name: "Open the terminal" }).click();
  expect(opened).toBe(1);
  claude.problem = null; // signed in, in the terminal
  await expect(page.getByText("Claude is signed in.")).toBeVisible({ timeout: 10_000 });
  await page.getByRole("button", { name: "Done" }).click();
  await expect(page.getByRole("button", { name: "Find jobs" })).toBeEnabled();
  await expect(page.getByText("isn't signed in")).toHaveCount(0);
});

test("the saved job search comes along", async ({ browser }) => {
  const email = newEmail();
  const pc = await device(browser, { problem: null });
  await register(pc, email);
  await account(pc, email).waitFor();
  await pc.route("**/api/jobs/search", (route) =>
    route.fulfill({
      body: `${JSON.stringify({ type: "done", offers: [], rejected: ["site.sk/1"], portals: [], plan: { placeKnown: true, terms: { sk: ["tester"], cz: ["tester"] }, titleWords: ["test"], towns: {} } })}\n`,
    }),
  );
  await pc.getByRole("button", { name: "Find jobs" }).click();
  await pc.getByLabel("What job").fill("software tester");
  await pc.getByRole("textbox", { name: "Where" }).fill("Trnava");
  await pc.getByRole("button", { name: "Search", exact: true }).click();
  await expect(pc.getByText("nothing new.")).toBeVisible();
  await saved(pc, email);

  const laptop = await device(browser, { problem: null });
  await signIn(laptop, email);
  await expect(laptop.locator(".jobsearch-summary")).toContainText("software tester · Trnava");
  await expect(laptop.getByRole("button", { name: "Refresh offers" })).toBeEnabled();
});
