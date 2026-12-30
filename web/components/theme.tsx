"use client";
import { createContext, type ReactNode, useContext, useState } from "react";

export type Theme = "light" | "dark" | "system";
export const THEME_COOKIE = "theme";
const Context = createContext<{ theme: Theme; setTheme: (t: Theme) => void } | null>(null);
export const useTheme = () => useContext(Context)!;

/** The server already writes the saved choice into the page, so it never flashes in the wrong colours. */
export function ThemeProvider({ initial, children }: { initial: Theme; children: ReactNode }) {
  const [theme, set] = useState(initial);
  const setTheme = (next: Theme) => {
    set(next);
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  };
  return <Context value={{ theme, setTheme }}>{children}</Context>;
}
