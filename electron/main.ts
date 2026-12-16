import { app, BrowserWindow, Menu, nativeTheme, net, protocol, screen, session, shell } from "electron";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, normalize, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHelper } from "../server/jobs/service";
import { createUpdates } from "./update";

/*
 * The desktop app: the same pages as on the web, in a window of their own, with the job search helper
 * built in. The pages come from app://applyboard, an address that never changes, because what the
 * board stores belongs to the address it was stored under.
 */

const PAGES = join(dirname(fileURLToPath(import.meta.url)), "../dist");
const HOME = "app://applyboard/";
/** Time for changes to reach the account after the window is closed. */
const LAST_SYNC = 3000;
/**
 * Chromium keeps what a page stores in memory for a while, up to a minute after many changes. A crash or a
 * killed program would take the newest cards along, so it's told to write them down. Costs nothing when there's
 * nothing new.
 */
const WRITE_DOWN = 1000;

// the account server, as it was when the app was built
const SERVER = import.meta.env.VITE_SUPABASE_URL ?? "";
const CSP = [
  "default-src 'self'",
  `connect-src 'self' ${SERVER}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } },
]);

// tests start the app with a folder of their own instead of the user's data
if (process.env.APPLYBOARD_DATA) app.setPath("userData", process.env.APPLYBOARD_DATA);

// ------------------------------------------------------------------ pages and the helper

const { handle: helper, stop: stopSearch } = createHelper();

async function answer(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.host !== "applyboard") return new Response("Not found", { status: 404 });
  if (/^\/api\/update(\/|$)/.test(url.pathname)) return updates.handle(request);
  if (url.pathname.startsWith("/api/jobs/")) {
    url.pathname = url.pathname.slice("/api/jobs".length);
    return helper(
      new Request(url.href.replace(/^app:/, "http:"), {
        method: request.method,
        headers: request.headers,
        ...(request.body ? { body: request.body, duplex: "half" } : {}),
      }),
    );
  }
  const path = normalize(join(PAGES, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  if (!path.startsWith(PAGES + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile())
    return new Response("Not found", { status: 404 });
  const file = await net.fetch(pathToFileURL(path).href);
  const headers = new Headers(file.headers);
  headers.set("content-security-policy", CSP);
  headers.set("x-content-type-options", "nosniff");
  return new Response(file.body, { status: file.status, headers });
}

// ------------------------------------------------------------------ the window

interface Place {
  x?: number;
  y?: number;
  width: number;
  height: number;
  maximized?: boolean;
}

const placeFile = () => join(app.getPath("userData"), "window.json");

function readPlace(): Place {
  const usual = { width: 1280, height: 860 };
  try {
    const { x, y, width, height, maximized } = JSON.parse(readFileSync(placeFile(), "utf8")) as Place;
    if (![width, height].every((n) => Number.isInteger(n) && n >= 320)) return usual;
    const size = { width, height, maximized: maximized === true };
    // a monitor that isn't there any more would leave the window where nobody can see it
    const seen = screen.getAllDisplays().some(({ workArea: area }) => {
      const across = Math.min(x! + width, area.x + area.width) - Math.max(x!, area.x);
      return across >= 100 && y! >= area.y && y! <= area.y + area.height - 50;
    });
    return seen && Number.isInteger(x) && Number.isInteger(y) ? { ...size, x, y } : size;
  } catch {
    return usual;
  }
}

function savePlace(window: BrowserWindow) {
  try {
    mkdirSync(app.getPath("userData"), { recursive: true });
    writeFileSync(placeFile(), JSON.stringify({ ...window.getNormalBounds(), maximized: window.isMaximized() }));
  } catch {
    /* the window opens in its usual place next time */
  }
}

/** An open form with something typed in asks before it's thrown away (see Editor), and then nothing closes. */
async function mayClose({ webContents }: BrowserWindow): Promise<boolean> {
  const ask = 'window.dispatchEvent(new Event("applyboard:close", { cancelable: true }))';
  // a page that has crashed or hangs can't keep the window open
  const silence = new Promise<boolean>((resolve) => setTimeout(() => resolve(true), 1000));
  return Promise.race([webContents.executeJavaScript(ask).catch(() => true) as Promise<boolean>, silence]);
}

/** Links to ads, mail and the like belong to the user's own programs. */
function openOutside(url: string) {
  if (/^(https?|mailto|tel):/i.test(url)) void shell.openExternal(url);
}

let window: BrowserWindow | null = null;
let leaving: NodeJS.Timeout | undefined;
/** A new version is about to take over; closing doesn't wait any more. */
let replacing = false;

function open() {
  const { maximized, ...place } = readPlace();
  const opened = new BrowserWindow({
    ...place,
    minWidth: 360,
    minHeight: 480,
    title: "applyboard",
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#12110d" : "#f1ede3",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  window = opened;
  if (maximized) opened.maximize();
  opened.setMenuBarVisibility(false);
  opened.once("ready-to-show", () => opened.show());
  opened.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: "deny" };
  });
  opened.webContents.on("will-navigate", (event, url) => {
    if (url.startsWith(HOME)) return;
    event.preventDefault();
    openOutside(url);
  });

  // the page that was waiting for the offers is gone
  opened.webContents.on("did-navigate", () => stopSearch());
  // the page has crashed, most likely out of memory; everything saved is still there. Not over and over, though
  let crashed = 0;
  opened.webContents.on("render-process-gone", (_, { reason }) => {
    stopSearch();
    if (reason === "clean-exit" || leaving || replacing || Date.now() - crashed < 10_000) return;
    crashed = Date.now();
    opened.webContents.reload();
  });
  // an update starts only when nothing is being typed; by then the new version is already in place
  opened.webContents.on("will-prevent-unload", (event) => replacing && event.preventDefault());

  let asking = false;
  // a hidden page sends what's waiting right away (see useSync); give it a moment before it's gone
  opened.on("close", (event) => {
    if (replacing) return;
    event.preventDefault();
    if (leaving || asking) return;
    asking = true;
    void mayClose(opened).then((yes) => {
      asking = false;
      if (!yes || replacing || opened.isDestroyed()) return;
      savePlace(opened);
      stopSearch();
      opened.hide();
      leaving = setTimeout(() => opened.destroy(), LAST_SYNC);
    });
  });
  opened.on("closed", () => {
    window = null;
    leaving = undefined;
  });
  void opened.loadURL(HOME);
}

const updates = createUpdates(
  async () => {
    stopSearch();
    // closing at this very moment is the same thing, only without coming back
    clearTimeout(leaving);
    leaving = undefined;
    if (window) {
      savePlace(window);
      // the same as closing it: what's waiting gets to the account first
      window.hide();
      await new Promise((resolve) => setTimeout(resolve, LAST_SYNC));
    }
    session.defaultSession.flushStorageData();
    replacing = true;
    // the new version starts while this one is still leaving
    app.releaseSingleInstanceLock();
  },
  () => {
    replacing = false;
    app.requestSingleInstanceLock();
    window?.show();
  },
);

/** Never shown; it's there for the shortcuts. Copying and pasting work without it. */
const shortcuts = Menu.buildFromTemplate([
  {
    label: "applyboard",
    submenu: [
      { role: "reload" },
      { role: "resetZoom" },
      { role: "zoomIn" },
      { role: "zoomIn", accelerator: "CmdOrCtrl+=" },
      { role: "zoomOut" },
      { role: "togglefullscreen" },
      { role: "quit" },
    ],
  },
]);

if (!app.requestSingleInstanceLock()) {
  // two copies would write over each other's storage; the running one comes forward instead
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!window) return open();
    // started again right after closing
    clearTimeout(leaving);
    leaving = undefined;
    if (window.isMinimized()) window.restore();
    window.show();
    window.focus();
  });
  app.on("window-all-closed", () => app.quit());
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(shortcuts);
    protocol.handle("app", answer);
    // copying a command to the clipboard is all the app ever needs
    session.defaultSession.setPermissionRequestHandler((_, permission, done) => done(permission === "clipboard-sanitized-write"));
    open();
    setInterval(() => session.defaultSession.flushStorageData(), WRITE_DOWN);
    updates.start();
    // the computer is shutting down: nobody is there to answer, and an open form mustn't hold it up.
    // Not any earlier than here, because Electron puts its own handler in place while starting.
    process.on("SIGTERM", () => {
      session.defaultSession.flushStorageData();
      window?.destroy();
      app.quit();
    });
  });
}
