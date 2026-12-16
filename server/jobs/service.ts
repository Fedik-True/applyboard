import type { IncomingMessage, ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { LANGS } from "../../src/i18n/languages";
import { readAi } from "../../src/logic/ai";
import { HELPER_HEADER, readCriteria, readPlan, type SearchEvent, type SearchRequest } from "../../src/logic/jobSearch";
import { AiError } from "./ask";
import { ASSISTANTS } from "./assistants";
import { openLogin } from "./install";
import { search } from "./search";

const MAX_BODY = 2_000_000;

/**
 * Only for the app itself, opened on this computer. Any website may send requests to localhost, and one
 * that could start a search would be spending the user's limits.
 */
export function isOwnRequest(req: IncomingMessage): boolean {
  const { host = "", origin } = req.headers;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const near = /^(::1|127\.|::ffff:127\.)/.test(req.socket.remoteAddress ?? "");
  return local && near && (!origin || origin === `http://${host}`) && req.headers[HELPER_HEADER] === "1";
}

export function readRequest(body: unknown): SearchRequest | null {
  const b = body as Partial<SearchRequest> | null;
  const criteria = readCriteria(b?.criteria);
  if (!b || !criteria) return null;
  return {
    ai: readAi(b.ai),
    criteria,
    lang: LANGS.find((lang) => lang === b.lang) ?? "en",
    plan: readPlan(b.plan),
    skip: Array.isArray(b.skip) ? b.skip.filter((s) => typeof s === "string") : [],
    board: Array.isArray(b.board) ? b.board.filter((a) => typeof a?.company === "string" && typeof a?.role === "string") : [],
  };
}

const json = (status: number, body: object) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

async function readJson(request: Request): Promise<unknown> {
  if (!/^application\/json\b/.test(request.headers.get("content-type") ?? "")) return null;
  const text = await request.text();
  try {
    return text.length > MAX_BODY ? null : JSON.parse(text);
  } catch {
    return null;
  }
}

/** The helper itself, the same for the development server and the desktop app. Checking who's asking is up to them. */
export function createHelper(run = search, assistants = ASSISTANTS, login = openLogin) {
  /** Searches that were asked for and haven't ended, by the id the page gave them. */
  const asked = new Map<AbortController, unknown>();
  let current: { abort: AbortController; done: Promise<void> } | null = null;

  function startSearch(request: SearchRequest, id: unknown): Response {
    const abort = new AbortController();
    asked.set(abort, id);
    const { status, ask } = assistants[request.ai];
    const encoder = new TextEncoder();
    // one JSON per line, so the page can show what's happening
    const body = new ReadableStream<Uint8Array>({
      async start(stream) {
        const send = (event: SearchEvent) => {
          if (!abort.signal.aborted) stream.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        };
        const close = () => {
          asked.delete(abort);
          try {
            stream.close();
          } catch {
            /* the page is gone already */
          }
        };
        // a cancelled one needs a moment to end
        if (current?.abort.signal.aborted) await current.done;
        if (current || abort.signal.aborted) {
          send({ type: "error", error: "busy" });
          return close();
        }
        const work = async () => {
          try {
            const missing = await status();
            if (missing) throw new AiError(missing);
            await run(request, ask, abort.signal, send);
          } catch (e) {
            if (!abort.signal.aborted) {
              console.error("[jobs]", e);
              send({ type: "error", error: e instanceof AiError ? e.kind : "ai-failed" });
            }
          } finally {
            current = null;
            close();
          }
        };
        current = { abort, done: Promise.resolve() };
        current.done = work();
      },
      // the page was closed or the search cancelled: stop the assistant too, not only the answer
      cancel: () => abort.abort(),
    });
    return new Response(body, {
      headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
    });
  }

  /** Stops every search, also one still waiting for its turn; with an id, only that one. */
  const stop = (id?: unknown) => {
    for (const [abort, own] of asked) if (id === undefined || own === id) abort.abort();
  };

  const handle = async (request: Request): Promise<Response> => {
    const { pathname, searchParams } = new URL(request.url);
    const route = `${request.method} ${pathname}`;
    const ai = readAi(searchParams.get("name"));
    if (route === "GET /status") return json(200, { helper: "applyboard" });
    if (route === "GET /ai") return json(200, { problem: await assistants[ai].status(), platform: process.platform });
    if (route === "POST /login") return json(200, { opened: await login(ai) });
    if (route === "POST /search") {
      const body = await readJson(request);
      const wanted = readRequest(body);
      return wanted ? startSearch(wanted, (body as { id?: unknown }).id) : json(400, { error: "bad request" });
    }
    if (route === "POST /cancel") {
      stop(((await readJson(request)) as { id?: unknown } | null)?.id ?? "");
      return json(200, {});
    }
    return json(404, { error: "not found" });
  };
  return { handle, stop };
}

/** The helper behind the development server. */
export function createService(...parts: Parameters<typeof createHelper>) {
  const { handle } = createHelper(...parts);
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const response = isOwnRequest(req)
      ? await handle(
          new Request(new URL(req.url ?? "/", "http://localhost"), {
            method: req.method,
            headers: Object.entries(req.headers).flatMap(([k, v]): [string, string][] => (typeof v === "string" ? [[k, v]] : [])),
            ...(req.method === "GET" || req.method === "HEAD" ? {} : { body: Readable.toWeb(req) as BodyInit, duplex: "half" }),
          }),
        )
      : json(403, { error: "only for the app on this computer" });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    const reader = response.body?.getReader();
    res.on("close", () => void reader?.cancel().catch(() => {}));
    for (let part = await reader?.read(); part && !part.done; part = await reader?.read()) res.write(part.value);
    res.end();
  };
}
