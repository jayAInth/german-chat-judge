"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { createContext, type ReactNode, useContext, useState } from "react";

/* Which panels are open. "auto" lets the width decide, until the visitor uses the button. */

type Pane = "auto" | "open" | "closed";
type View = { list: Pane; side: Pane; toggle: (which: "list" | "side") => void; openSide: () => void };
const Context = createContext<View | null>(null);
export const useView = () => useContext(Context)!;

const roomFor = { list: "(min-width: 768px)", side: "(min-width: 1024px)" };

export function ViewProvider({ children }: { children: ReactNode }) {
  const [panes, set] = useState<{ list: Pane; side: Pane }>({ list: "auto", side: "auto" });
  const isOpen = (which: "list" | "side", pane: Pane) => (pane === "auto" ? matchMedia(roomFor[which]).matches : pane === "open");
  return (
    <Context
      value={{
        ...panes,
        toggle: (which) => set((p) => ({ ...p, [which]: isOpen(which, p[which]) ? "closed" : "open" })),
        openSide: () => set((p) => (isOpen("side", p.side) ? p : { ...p, side: "open" })),
      }}
    >
      {children}
    </Context>
  );
}

/** The address holds what is open, so back, forward and reload work. On phones "view=side" is its own screen. */
export function usePlace() {
  const params = useSearchParams();
  const router = useRouter();
  const go = (next: Record<string, string | null>, how: "push" | "replace" = "push") => {
    const p = new URLSearchParams(location.search);
    for (const [k, v] of Object.entries(next)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    const url = `${location.pathname}${p.size ? `?${p}` : ""}`;
    if (url !== `${location.pathname}${location.search}`) history[how === "push" ? "pushState" : "replaceState"](null, "", url);
  };
  return { chat: params.get("chat"), example: params.get("example"), side: params.get("view") === "side", go, router };
}
