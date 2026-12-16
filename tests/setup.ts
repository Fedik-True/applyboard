import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

afterEach(() => {
  // tests of the local helper run without a browser
  if (typeof window === "undefined") return;
  cleanup();
  localStorage.clear();
});
