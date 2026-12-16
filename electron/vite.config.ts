import { builtinModules } from "node:module";
import { defineConfig } from "vite";

/** The desktop app's own code in one file. The pages are built the same way as for the web. */
export default defineConfig({
  root: "electron",
  envDir: "..",
  // electron-updater goes into the file too; the packaged app has no node_modules
  ssr: { noExternal: true },
  build: {
    ssr: "main.ts",
    outDir: "../dist-electron",
    emptyOutDir: true,
    target: "node24",
    rollupOptions: { external: ["electron", ...builtinModules, /^node:/], output: { entryFileNames: "main.js" } },
  },
});
