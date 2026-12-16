import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron, expect, test, type ElectronApplication, type Page } from "@playwright/test";

let data: string;
let app: ElectronApplication;
let page: Page;
/** The app itself: on Windows app.process() is the command line that started it, and killing that changes nothing. */
let pid: number;

async function start() {
  const packaged = process.env.APPLYBOARD_APP;
  app = await _electron.launch({
    ...(packaged ? { executablePath: packaged, args: [] } : { args: ["."] }),
    env: { ...(process.env as Record<string, string>), APPLYBOARD_DATA: data },
  });
  page = await app.firstWindow();
  await page.locator(".topbar").waitFor();
  pid = await app.evaluate(() => process.pid);
}

function running() {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

test.beforeEach(async () => {
  data = mkdtempSync(join(tmpdir(), "applyboard-desktop-"));
  await start();
});
test.afterEach(async () => {
  await app.evaluate(({ app }) => app.exit()).catch(() => {});
  // it ends only after Playwright has let go of it, so nothing here may block; and Windows deletes no open files
  await expect.poll(running, { timeout: 20_000 }).toBe(false);
  await rm(data, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
});

/** A copy built without the address of a server, like one from a fresh clone, has no accounts to offer. */
const accounts = () => page.locator(".account-button").count();
const withoutAccount = async () => {
  if (await accounts()) await page.getByRole("dialog").locator("footer button").first().click();
};
const close = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());

async function add(company: string) {
  await page.keyboard.press("n");
  const dialog = page.getByRole("dialog");
  await dialog.locator("input").nth(0).fill(company);
  await dialog.locator("input").nth(1).fill("Tester");
  await dialog.locator('button[type="submit"]').click();
  await expect(page.getByText(company).first()).toBeVisible();
}

test("offers an account once, and works without one", async () => {
  test.skip(!(await accounts()), "built without accounts");
  await expect(page.locator('input[type="password"]')).toBeVisible();
  await withoutAccount();
  await expect(page.locator(".card").first()).toBeVisible();
  await page.reload();
  await page.locator(".card").first().waitFor();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("keeps the cards after being closed and started again", async () => {
  await withoutAccount();
  await add("Desktop s.r.o.");
  const closed = app.waitForEvent("close");
  await close();
  await closed;
  await start();
  await expect(page.getByText("Desktop s.r.o.").first()).toBeVisible();
});

test("has the job search built in", async () => {
  await withoutAccount();
  await expect(page.locator(".jobsearch-bar")).toBeVisible();
  const claude = await page.evaluate(async () => (await fetch("/api/jobs/ai?name=claude")).json());
  expect(claude).toMatchObject({ platform: process.platform });
  const refused = await page.evaluate(async () => (await fetch("/api/jobs/search", { method: "POST", body: "{}" })).status);
  expect(refused).toBe(400);
});

test("a page can't reach the computer, and links open in the browser", async () => {
  expect(await page.evaluate(() => [typeof (window as { require?: unknown }).require, typeof process])).toEqual([
    "undefined",
    "undefined",
  ]);
  for (const path of [
    "/../package.json",
    "/%2e%2e/package.json",
    "/..%2fpackage.json",
    "/..%5cpackage.json",
    "/assets",
    "/C:/Windows/win.ini",
  ]) {
    expect(await page.evaluate(async (p) => (await fetch(p)).status, path)).toBe(404);
  }
  // only its own files and the account server
  expect(
    await page.evaluate(() =>
      fetch("https://example.com").then(
        () => "reached",
        () => "blocked",
      ),
    ),
  ).toBe("blocked");
  await app.evaluate(({ shell }) => {
    shell.openExternal = async (url) => void ((globalThis as { opened?: string[] }).opened ??= []).push(url);
  });
  await page.evaluate(() => {
    window.open("https://www.profesia.sk/");
    window.open("file:///etc/passwd");
    window.location.href = "https://example.com/";
  });
  await page.waitForTimeout(500);
  expect(await app.evaluate(() => (globalThis as { opened?: string[] }).opened)).toEqual([
    "https://www.profesia.sk/",
    "https://example.com/",
  ]);
  expect(page.url()).toBe("app://applyboard/");
  expect(app.windows()).toHaveLength(1);
});

test("keeps the cards when the program is killed moments later", async () => {
  await withoutAccount();
  for (const company of ["First", "Second", "Third"]) await add(company);
  await page.waitForTimeout(2500);
  const closed = app.waitForEvent("close");
  process.kill(pid, "SIGKILL");
  await closed;
  await start();
  for (const company of ["First", "Second", "Third"]) await expect(page.getByText(company).first()).toBeVisible();
});

test("asks before closing over something half typed, and closes the second time", async () => {
  await withoutAccount();
  await page.keyboard.press("n");
  await page.getByRole("dialog").locator("input").first().fill("Half typed");
  await close();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  // longer than closing takes
  await page.waitForTimeout(4000);
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible())).toBe(true);
  const closed = app.waitForEvent("close");
  await close();
  await closed;
});

test("an open form doesn't hold up a computer that's shutting down", async () => {
  test.skip(process.platform === "win32", "Windows doesn't send signals");
  await withoutAccount();
  await page.keyboard.press("n");
  await page.getByRole("dialog").locator("input").first().fill("Half typed");
  const closed = app.waitForEvent("close", { timeout: 5000 });
  process.kill(pid, "SIGTERM");
  await closed;
});

test("comes back after the page crashes", async () => {
  await withoutAccount();
  await add("Before the crash");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.forcefullyCrashRenderer());
  const text = () =>
    app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0]
        .webContents.executeJavaScript("document.body.innerText")
        .catch(() => ""),
    );
  await expect.poll(text, { timeout: 20_000 }).toContain("Before the crash");
});

test("opens where it can be seen, whatever was remembered", async () => {
  for (const place of ['{"x":90000,"y":-90000,"width":900,"height":700}', '{"width":1e999}', "{broken", "null"]) {
    const closed = app.waitForEvent("close");
    await app.evaluate(({ app }) => app.exit());
    await closed;
    writeFileSync(join(data, "window.json"), place);
    await start();
    const seen = await app.evaluate(({ BrowserWindow, screen }) => {
      const window = BrowserWindow.getAllWindows()[0].getBounds();
      const { workArea: area } = screen.getDisplayMatching(window);
      return window.x < area.x + area.width && window.x + window.width > area.x && window.y >= area.y - 50 && window.width >= 360;
    });
    expect(seen, place).toBe(true);
  }
});

test("a second start brings the first window forward instead of opening another", async () => {
  await withoutAccount();
  const [program, ...args] = await app.evaluate(({ app }) => [process.execPath, ...(app.isPackaged ? [] : [app.getAppPath()])]);
  const second = spawn(program, args, { env: { ...process.env, APPLYBOARD_DATA: data }, stdio: "ignore" });
  const code = await new Promise((resolve) => second.on("exit", resolve));
  expect(code).toBe(0);
  expect(app.windows()).toHaveLength(1);
  await expect(page.locator(".topbar")).toBeVisible();
});
