import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron, expect, test } from "@playwright/test";

const sql = (query: string) =>
  execFileSync("docker", ["exec", "supabase_db_applyboard", "psql", "-U", "postgres", "-tAc", query], {
    encoding: "utf8",
  }).trim();

test("the desktop app sends the last change even when it's closed right after", async () => {
  const env = { ...(process.env as Record<string, string>), ...server() };
  execFileSync("npm", ["run", "desktop:build"], { env, stdio: "ignore" });
  const data = mkdtempSync(join(tmpdir(), "applyboard-desktop-"));
  const app = await _electron.launch({ args: ["."], env: { ...env, APPLYBOARD_DATA: data } });
  const page = await app.firstWindow();
  // the account is offered on the first start
  const dialog = page.getByRole("dialog");
  await dialog.locator(".account-links button").first().click();
  const email = `desktop-${crypto.randomUUID()}@example.test`;
  await dialog.locator('input[type="email"]').fill(email);
  await dialog.locator('input[type="password"]').fill("only-for-this-test");
  await dialog.locator('input[name="code"]').fill(sql("select private.new_invite()"));
  await dialog.locator('button[type="submit"]').click();
  await expect(page.locator(`[title*="${email}"]`)).toBeVisible();
  await page.keyboard.press("Escape"); // Claude may not be signed in on this computer
  await page.locator(".topbar button.primary").click();
  await dialog.locator("input").nth(0).fill("Last minute Ltd.");
  await dialog.locator("input").nth(1).fill("Tester");
  await dialog.locator('button[type="submit"]').click();
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await closed;
  expect(
    sql(
      `select data->>'company' from public.items i join auth.users u on u.id = i.user_id where u.email = '${email}' and i.id like 'card:%'`,
    ),
  ).toBe("Last minute Ltd.");
  rmSync(data, { recursive: true, force: true });
});

function server() {
  const status = execFileSync("npx", ["supabase", "status", "-o", "json"], {
    stdio: ["ignore", "pipe", "ignore"],
    encoding: "utf8",
  });
  const { API_URL, PUBLISHABLE_KEY } = JSON.parse(status) as Record<string, string>;
  return { VITE_SUPABASE_URL: API_URL, VITE_SUPABASE_KEY: PUBLISHABLE_KEY };
}
