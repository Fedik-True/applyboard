import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { jobSearch } from "./server/jobs/plugin.ts";

export default defineConfig({
  // relative paths, so the same build works on GitHub Pages under /applyboard/
  base: "./",
  plugins: [react(), jobSearch()],
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.{ts,tsx}"],
    setupFiles: ["tests/setup.ts"],
  },
});
