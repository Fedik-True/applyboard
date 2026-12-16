import { app, type ClientRequest } from "electron";
import electronUpdater, { type CancellationToken as Token } from "electron-updater";
import type { UpdateState } from "../src/logic/update";

/*
 * New versions come from the project's releases on GitHub; every push to main that passes the tests makes
 * one. Each holds the whole app, so it doesn't matter how many were skipped. The app only says that there
 * is one, and nothing is downloaded before the user clicks.
 *
 * none → available → downloading → ready → installing, and the new version starts. "ready" lasts until the
 * page says that nobody is in the middle of something (useUpdate).
 */

const HOW_OFTEN = 10 * 60_000;
/** A connection can hang without ever failing, and neither Electron nor electron-updater has a limit for that. */
const STALLED = Number(process.env.APPLYBOARD_STALLED) || 60_000;

const json = (body: object) => Response.json(body, { headers: { "cache-control": "no-store" } });

/** The part of the updater that makes requests; its types leave it out. */
interface Network {
  createRequest: (...args: unknown[]) => ClientRequest;
}

/** `leave` gets the app ready to be replaced, `stay` is for when that didn't work out. */
export function createUpdates(leave: () => Promise<void>, stay: () => void) {
  const { autoUpdater, CancellationToken } = electronUpdater;
  let current: UpdateState = { version: app.getVersion(), state: "none" };
  const set = (change: Partial<UpdateState>) => void (current = { ...current, ...change });
  let progress = () => {};

  const failed = (e: unknown) => {
    console.error("[update]", e);
    if (current.state === "installing") stay();
    set({ state: "failed" });
  };

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.logger = null;
  autoUpdater.on("download-progress", ({ percent }) => {
    progress();
    set({ percent: Math.round(percent) });
  });
  // what fails while looking or downloading is handled where it was started; this is for the installing
  autoUpdater.on("error", (e) => current.state === "installing" && failed(e));

  /**
   * Ends connections that hang. Cancelling isn't enough: a download of only the changed parts doesn't notice, and
   * the updater would hand out the same stuck attempt for ever. Closing the session's connections leaves those in
   * use alone. So every request is remembered here, and gets an error as if the network had failed.
   */
  const requests = new Set<ClientRequest>();
  const { httpExecutor: network } = autoUpdater as unknown as { httpExecutor: Network };
  const createRequest = network.createRequest.bind(network);
  network.createRequest = (...args) => {
    const request = createRequest(...args);
    // "close" comes as soon as the request is sent, long before the answer is complete, so it's no use here
    requests.add(request);
    // a download starts with a few small requests that report no progress of their own
    progress();
    return request;
  };
  const hangUp = () => {
    for (const request of requests) {
      request.abort();
      // what has ended in the meantime doesn't mind
      if (request.listenerCount("error")) request.emit("error", new Error("the connection hangs"));
    }
    requests.clear();
  };

  async function check() {
    requests.clear();
    const timer = setTimeout(hangUp, STALLED);
    try {
      return await autoUpdater.checkForUpdates();
    } finally {
      clearTimeout(timer);
    }
  }

  /** Being offline is nothing to bother anyone with: it looks again later. */
  async function look() {
    if (current.state !== "none" && current.state !== "available") return;
    const found = await check().catch(() => null);
    if (!found || (current.state !== "none" && current.state !== "available")) return;
    set(found.isUpdateAvailable ? { state: "available", next: found.updateInfo.version } : { state: "none", next: undefined });
  }

  /** Gives up when nothing has come for a while. What was downloaded is checked against the release's checksum. */
  async function download(token: Token) {
    let timer: NodeJS.Timeout;
    progress = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        token.cancel();
        hangUp();
      }, STALLED);
    };
    progress();
    try {
      await autoUpdater.downloadUpdate(token);
    } finally {
      clearTimeout(timer!);
      progress = () => {};
    }
  }

  async function install() {
    set({ state: "downloading", percent: 0 });
    try {
      // the newest one, not the one from when the button appeared
      const found = await check();
      // taken back in the meantime
      if (!found?.isUpdateAvailable) return set({ state: "none", next: undefined });
      set({ next: found.updateInfo.version });
      await download(new CancellationToken());
      set({ state: "ready" });
    } catch (e) {
      failed(e);
    }
  }

  async function restart() {
    set({ state: "installing" });
    try {
      await leave();
      // without questions, and start again afterwards
      autoUpdater.quitAndInstall(true, true);
    } catch (e) {
      failed(e);
    }
  }

  return {
    start: () => {
      if (!app.isPackaged) return;
      void look();
      setInterval(() => void look(), HOW_OFTEN);
    },
    handle: (request: Request): Response => {
      const route = `${request.method} ${new URL(request.url).pathname}`;
      if (route === "POST /api/update/install" && ["available", "failed"].includes(current.state)) void install();
      if (route === "POST /api/update/restart" && current.state === "ready") void restart();
      return json(current);
    },
  };
}
