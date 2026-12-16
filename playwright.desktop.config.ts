import { defineConfig } from "@playwright/test";

/*
 * The desktop app itself. Builds it first:  npm run test:desktop
 * APPLYBOARD_APP=<path to a packaged program> tests that one instead.
 */
export default defineConfig({ testDir: "e2e/desktop", reporter: "list", workers: 1, timeout: 60_000 });
