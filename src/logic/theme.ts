import { useEffect, useState } from "react";
import { recall, remember } from "./remember";

/* Light or dark: like the system until the user chooses, and then as chosen. */

export type Theme = "light" | "dark";

export const THEME_KEY = "applyboard:theme";
/** The colour of the paper, for the browser's own frame around the page. */
const PAPER: Record<Theme, string> = { light: "#f1ede3", dark: "#12110d" };

const system = () => (typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : null);

function chosen(): Theme | null {
  const theme = recall(THEME_KEY);
  return theme === "dark" || theme === "light" ? theme : null;
}

const current = (): Theme => chosen() ?? (system()?.matches ? "dark" : "light");

export function useTheme(): [Theme, () => void] {
  const [theme, setTheme] = useState(current);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PAPER[theme]);
  }, [theme]);

  useEffect(() => {
    const look = () => setTheme(current());
    const media = system();
    media?.addEventListener("change", look);
    window.addEventListener("storage", look); // switched in another tab
    look(); // or it changed before anybody was listening
    return () => {
      media?.removeEventListener("change", look);
      window.removeEventListener("storage", look);
    };
  }, []);

  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    remember(THEME_KEY, next);
    setTheme(next);
  };
  return [theme, toggle];
}
