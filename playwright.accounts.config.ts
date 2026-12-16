import { execFileSync } from "node:child_process";
import { defineConfig, devices } from "@playwright/test";
import main from "./playwright.config";

/*
 * Accounts and syncing, against a copy of the server running in Docker on this computer:
 *   npx supabase start && npm run test:accounts
 */
const status = execFileSync("npx", ["supabase", "status", "-o", "json"], {
  stdio: ["ignore", "pipe", "ignore"],
  encoding: "utf8",
});
const { API_URL, PUBLISHABLE_KEY } = JSON.parse(status) as Record<string, string>;

export default defineConfig({
  testDir: "e2e/accounts",
  reporter: "list",
  use: { ...main.use, ...devices["Desktop Chrome"], baseURL: "http://localhost:4175" },
  webServer: {
    command:
      "npx vite build --outDir node_modules/.cache/accounts && npx vite preview --outDir node_modules/.cache/accounts --port 4175 --strictPort",
    url: "http://localhost:4175",
    env: { VITE_SUPABASE_URL: API_URL, VITE_SUPABASE_KEY: PUBLISHABLE_KEY },
    timeout: 120_000,
  },
});
