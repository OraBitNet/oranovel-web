import { useSyncExternalStore } from "react";
import type { ReactNode } from "react";

export type Theme = "light" | "dark";

const KEY = "oranovel.admin.theme";
const listeners = new Set<() => void>();

function read(): Theme {
  if (typeof document === "undefined") return "light";
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function setTheme(theme: Theme): void {
  document.documentElement.setAttribute("data-theme", theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage disabled: the attribute still applies for this page.
  }
  listeners.forEach((fn) => fn());
}

export function toggleTheme(): void {
  setTheme(read() === "dark" ? "light" : "dark");
}

/** Theme is owned by <html data-theme>; this hook reads it without a first-paint flash. */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "light" as Theme);
}

/** Keeps the stored preference and the document attribute in sync on load. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  // The inline bootstrap in index.html already set the attribute before paint.
  return <>{children}</>;
}
