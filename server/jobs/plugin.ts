import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { runnerImport, type Connect, type Plugin } from "vite";

/*
 * Adds the job search to `npm run dev` and `npm run preview`. It's loaded on the first request, so
 * neither the build nor a visitor who never searches pays for it.
 */
export function jobSearch(): Plugin {
  let service: Promise<(req: IncomingMessage, res: ServerResponse) => Promise<void>> | undefined;
  const handler: Connect.NextHandleFunction = (req, res, next) => {
    service ??= runnerImport<typeof import("./service")>(fileURLToPath(new URL("./service.ts", import.meta.url)), {
      configFile: false,
      logLevel: "error",
    }).then(({ module }) => module.createService());
    service.then((handle) => handle(req, res)).catch(next);
  };
  return {
    name: "applyboard-job-search",
    configureServer: (server) => void server.middlewares.use("/api/jobs", handler),
    configurePreviewServer: (server) => void server.middlewares.use("/api/jobs", handler),
  };
}
