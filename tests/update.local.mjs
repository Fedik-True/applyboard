/*
 * Updates the packaged Linux app for real, as if from GitHub: the app is sent to a stand-in on this computer that
 * answers like github.com does. Not part of `npm test`.
 *   for v in 9 10 11; do
 *     npx electron-builder --linux --publish never -c.extraMetadata.version=1.0.$v -c.directories.output=<folder>/$v
 *   done
 *   node tests/update.local.mjs <folder>/9 <folder>/10 <folder>/11
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron } from "@playwright/test";

const [oldDir, nextDir, newestDir] = process.argv.slice(2);
const FILE = "applyboard-linux-x86_64.AppImage";
const versionOf = (folder) => /^version: (.+)$/m.exec(readFileSync(join(folder, "latest-linux.yml"), "utf8"))[1];
const dir = mkdtempSync(join(tmpdir(), "applyboard-update-"));
const folder = join(dir, "programs");
mkdirSync(folder);
const program = join(folder, FILE);
copyFileSync(join(oldDir, FILE), program);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ------------------------------------------------------------------ the stand-in for GitHub

let released = nextDir;
let how = "fine";
let downloads = 0;
const REPO = "/Fedik-True/applyboard/releases";
execFileSync(
  "openssl",
  "req -x509 -newkey rsa:2048 -nodes -days 2 -subj /CN=github.com -keyout key.pem -out cert.pem".split(" "),
  { cwd: dir, stdio: "ignore" },
);
const tls = { key: readFileSync(join(dir, "key.pem")), cert: readFileSync(join(dir, "cert.pem")) };
const server = createServer(tls, (req, res) => {
  const { pathname } = new URL(req.url, "https://x");
  const tag = `v${versionOf(released)}`;
  const reply = (type, body) => res.writeHead(200, { "content-type": type }).end(body);
  if (how === "offline") return req.socket.destroy();
  if (pathname === `${REPO}.atom`)
    return reply(
      "application/atom+xml",
      `<feed><entry><title>${tag}</title><link rel="alternate" href="https://github.com${REPO}/tag/${tag}"/><content>x</content></entry></feed>`,
    );
  if (pathname === `${REPO}/latest`) return reply("application/json", JSON.stringify({ tag_name: tag }));
  // the files themselves are on another server
  if (pathname.startsWith(`${REPO}/download/${tag}/`))
    return res.writeHead(302, { location: `https://release-assets.githubusercontent.com/${pathname.split("/").pop()}` }).end();
  if (req.headers.host !== "release-assets.githubusercontent.com") return res.writeHead(404).end();
  const name = pathname.slice(1);
  if (name !== FILE && name !== "latest-linux.yml") return res.writeHead(404).end();
  const body = readFileSync(join(released, name));
  if (name !== FILE) return res.writeHead(200, { "content-length": body.length }).end(body);
  downloads++;
  if (how === "broken") return res.writeHead(500).end();
  const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? "");
  const part = range ? body.subarray(Number(range[1]), range[2] ? Number(range[2]) + 1 : undefined) : body;
  // only the parts that differ from the old version are downloaded, so it has to be wrong in what is sent
  if (how === "changed") part[part.length >> 1] ^= 255;
  res.writeHead(range ? 206 : 200, {
    "content-length": part.length,
    ...(range ? { "content-range": `bytes ${range[1]}-${Number(range[1]) + part.length - 1}/${body.length}` } : {}),
  });
  if (how === "stalled") return res.write(part.subarray(0, part.length >> 1));
  if (how === "cut") return res.write(part.subarray(0, part.length >> 1), () => setTimeout(() => res.destroy(), 200));
  if (how === "slow") return setTimeout(() => res.end(part), 5000);
  res.end(part);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const here = `127.0.0.1:${server.address().port}`;
const args = [
  `--host-resolver-rules=MAP github.com:443 ${here}, MAP *.githubusercontent.com:443 ${here}`,
  "--ignore-certificate-errors",
];

// ------------------------------------------------------------------ the app

const env = {
  ...process.env,
  APPLYBOARD_DATA: join(dir, "data"),
  XDG_CACHE_HOME: join(dir, "cache"),
  APPLYBOARD_STALLED: "6000",
};
/** The app that uses our own folder, nobody else's: its network helper names the folder, and its parent is the app. */
const running = () =>
  execFileSync("ps", ["-ww", "-eo", "ppid=,args="], { encoding: "utf8" })
    .split("\n")
    .filter((line) => line.includes("network.mojom.NetworkService") && line.includes(`--user-data-dir=${env.APPLYBOARD_DATA} `))
    .map((line) => parseInt(line));
const until = async (what, ms, yes) => {
  for (const end = Date.now() + ms; Date.now() < end; await wait(200)) if (await yes()) return;
  throw new Error(`waited in vain for: ${what}`);
};
const stop = async () => {
  for (const pid of running()) process.kill(pid);
  await until("the app to end", 20_000, () => !running().length);
};
const start = async () => {
  const app = await _electron.launch({ executablePath: program, args, env });
  const page = await app.firstWindow();
  await page.locator(".topbar").waitFor();
  return { app, page };
};
const button = (page) => page.locator("button.update");
const failed = (page) =>
  page.locator("button.update:not([disabled]) .visually-hidden").waitFor({ timeout: 120_000, state: "attached" });
const shown = async (page) => (await page.locator("footer").last().textContent()).match(/\d+\.\d+\.\d+/)?.[0];
const unchanged = () => assert.deepEqual(readFileSync(program), readFileSync(join(oldDir, FILE)), "the program must not change");
const type = async (page, company) => {
  await page.keyboard.press("n");
  await page.getByRole("dialog").locator("input").nth(0).fill(company);
  await page.getByRole("dialog").locator("input").nth(1).fill("Tester");
};
const save = (page) => page.getByRole("dialog").locator('button[type="submit"]').click();
const ok = (text) => console.log(`ok  ${text}`);

try {
  how = "offline";
  let { app, page } = await start();
  if (await page.locator(".account-button").count()) await page.getByRole("dialog").locator("footer button").first().click();
  await until("the version", 30_000, async () => (await shown(page)) === versionOf(oldDir));
  assert.equal(await button(page).count(), 0);
  await app.evaluate(({ app }) => app.exit()).catch(() => {});
  await stop();
  ok("without a connection the app starts and says nothing about updates");

  how = "fine";
  ({ app, page } = await start());
  await type(page, "Stays s.r.o.");
  await save(page);
  await button(page).waitFor({ timeout: 60_000 });
  assert.match(await button(page).getAttribute("title"), new RegExp(versionOf(nextDir).replaceAll(".", "\\.")));
  assert.equal(downloads, 0);
  ok(`${versionOf(oldDir)} offers ${versionOf(nextDir)}, and has downloaded nothing yet`);

  for (how of ["offline", "broken", "changed", "cut", "stalled"]) {
    await button(page).click();
    await page.waitForTimeout(700);
    await failed(page);
    unchanged();
    assert.ok(await page.getByText("Stays s.r.o.").first().isVisible());
    ok(`download ${how}: refused, the app goes on and lets you try again`);
  }

  how = "slow";
  await button(page).click();
  await wait(1500);
  const closed = app.waitForEvent("close");
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  await closed;
  await stop();
  unchanged();
  ok("closed in the middle of a download: it stays closed and the old version is whole");

  how = "fine";
  ({ app, page } = await start());
  await button(page).waitFor({ timeout: 60_000 });
  chmodSync(folder, 0o555);
  await button(page).click();
  await failed(page);
  assert.equal(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible()), true);
  unchanged();
  chmodSync(folder, 0o755);
  ok("in a folder that can't be written to: says so and goes on");

  // another commit, pushed after the button had appeared
  released = newestDir;
  how = "slow";
  const [old] = running();
  await button(page).dblclick();
  await wait(300);
  await type(page, "Typed during the download");
  await until("the download", 120_000, async () => /^(Restart|Reštart|Neu)/.test(await button(page).textContent()));
  await wait(8000);
  assert.deepEqual(running(), [old]);
  assert.equal(await page.getByRole("dialog").locator("input").nth(0).inputValue(), "Typed during the download");
  ok("downloaded while a form was open: the app waits, and the text is still there");
  await save(page);
  // Playwright's own "close" comes only after the new version ends too, so look at the processes
  await until("the old version to end", 60_000, () => !running().includes(old));
  await until("the new version to start by itself", 30_000, () => running().length === 1);
  assert.deepEqual(readFileSync(program), readFileSync(join(newestDir, FILE)));
  await wait(5000);
  assert.equal(running().length, 1, "and it should stay running");
  ok("once the form was saved, the app was replaced and started again by itself, once");
  await stop();

  ({ app, page } = await start());
  await until("the new version", 30_000, async () => (await shown(page)) === versionOf(newestDir));
  for (const company of ["Stays s.r.o.", "Typed during the download"])
    assert.ok(await page.getByText(company).first().isVisible(), company);
  await wait(3000);
  assert.equal(await button(page).count(), 0);
  ok(`straight to ${versionOf(newestDir)}, byte for byte as released; both cards are there, and nothing more to update`);

  await app.evaluate(({ app }) => app.exit()).catch(() => {});
  await stop();
  released = nextDir;
  ({ app, page } = await start());
  await wait(5000);
  assert.equal(await button(page).count(), 0);
  ok("an older release is never offered");
  await app.evaluate(({ app }) => app.exit()).catch(() => {});
} catch (e) {
  // said here, because cleaning up can fail as well
  console.error(e);
  process.exitCode = 1;
} finally {
  chmodSync(folder, 0o755);
  await stop();
  // after a failure the app may just be starting again
  await wait(5000);
  await stop();
  server.close();
  server.closeAllConnections();
  await wait(1000);
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
