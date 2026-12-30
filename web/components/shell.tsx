"use client";
import { Undo2 } from "lucide-react";
import { usePathname } from "next/navigation";
import { Tooltip } from "radix-ui";
import type { ReactNode } from "react";
import { useLang } from "./lang";
import { Rail } from "./rail";
import { useStore } from "./store";
import { usePlace, useView, ViewProvider } from "./view";

export function Shell({ children }: { children: ReactNode }) {
  return (
    <Tooltip.Provider delayDuration={400}>
      <ViewProvider>
        <Frame>{children}</Frame>
      </ViewProvider>
    </Tooltip.Provider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const { list, side } = useView();
  const { undo, notSaved } = useStore();
  const place = usePlace();
  const path = usePathname();
  // On phones one column fills the screen, and the tab bar goes away inside a chat.
  const screen = place.side ? "side" : place.chat || place.example || /^\/examples\/./.test(path) ? "center" : "list";
  return (
    <div className="app" data-list={list} data-side={side} data-screen={screen}>
      <a className="skip" href="#main">
        {t("Zum Inhalt springen", "Skip to content")}
      </a>
      <Rail />
      <div className="panels">{children}</div>
      <div className="toasts" role="status">
        {undo && (
          <p className="toast on">
            {t("Gelöscht", "Deleted")}
            <button type="button" onClick={undo}>
              <Undo2 aria-hidden="true" /> {t("Rückgängig", "Undo")}
            </button>
          </p>
        )}
        {notSaved && <p className="toast on">{t("Dieser Browser konnte die Prüfung nicht aufbewahren. Laden Sie sie als CSV.", "This browser could not keep the check. Download it as CSV.")}</p>}
      </div>
    </div>
  );
}
