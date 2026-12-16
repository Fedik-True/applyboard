import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

const local = !process.env.CI;

// on a developer machine, use an installed Chrome or Chromium instead of downloading a browser;
// when there is none, fall back to the one from `npx playwright install chromium`
const INSTALLED = ["/opt/google/chrome/chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
const executablePath = local ? (process.env.CHROME_PATH ?? INSTALLED.find((path) => existsSync(path))) : undefined;
const launchOptions = executablePath ? { executablePath } : {};

export default defineConfig({
  testDir: "e2e",
  testIgnore: ["accounts/**", "desktop/**"],
  fullyParallel: true,
  retries: local ? 0 : 1,
  reporter: local ? "list" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:4174",
    launchOptions,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] }, grepInvert: /@phone/ },
    // the same tests against `npm run dev`: React's strict mode runs effects twice there, which hides
    // and reveals different bugs than the build
    {
      name: "dev",
      use: { ...devices["Desktop Chrome"], baseURL: "http://localhost:5173" },
      grepInvert: /@phone/,
    },
    { name: "phone", use: { ...devices["Pixel 7"] }, grep: /@phone/ },
  ],
  webServer: [
    {
      command: "npm run build && npm run preview",
      url: "http://localhost:4174",
      reuseExistingServer: local,
      timeout: 120_000,
    },
    {
      // Vite allows one dev server per project, so a running one is used
      command: "npm run dev -- --strictPort",
      url: "http://localhost:5173",
      reuseExistingServer: local,
      timeout: 120_000,
    },
  ],
});
