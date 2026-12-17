import { useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
export const THEME_KEY = "amsol-theme";
const listeners = new Set<() => void>();

function read(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

let current: Theme = typeof window === "undefined" ? "light" : read();

function apply(theme: Theme) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.style.colorScheme = theme;
}

if (typeof document !== "undefined") apply(current);

export function setTheme(theme: Theme) {
  current = theme;
  apply(theme);
  listeners.forEach((listener) => listener());
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    return;
  }
}

export function useTheme() {
  const theme = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => "light" as Theme,
  );
  return { theme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") };
}
