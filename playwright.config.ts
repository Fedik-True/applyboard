import { defineConfig, devices } from "@playwright/test";

const local = !process.env.CI;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: local ? 0 : 1,
  reporter: local ? "list" : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:4174",
    // on a developer machine, use the installed Chrome instead of downloading a browser
    ...(local ? { channel: "chrome" } : {}),
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...(local ? { channel: "chrome" } : {}) }, grepInvert: /@phone/ },
    { name: "phone", use: { ...devices["Pixel 7"], ...(local ? { channel: "chrome" } : {}) }, grep: /@phone/ },
  ],
  webServer: {
    command: "npm run build && npm run preview",
    url: "http://localhost:4174",
    reuseExistingServer: local,
    timeout: 120_000,
  },
});
