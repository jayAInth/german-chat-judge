"use client";
import { ChevronDown, Copy, ShieldAlert, Sparkles, Undo2 } from "lucide-react";
import { useState } from "react";
import type { Reply } from "@/lib/judge/types";
import { useLang } from "./lang";
import { CopyButton } from "./ui";

/** The suggested message, docked where one would write. It can be changed before it is copied. */
export function ReplyBox({ reply, text, onShow }: { reply: Reply; text: string; onShow: (turn: number) => void }) {
  const { t } = useLang();
  const [value, setValue] = useState(text);
  const [open, setOpen] = useState(true);
  if (reply.state === "none" || reply.state === "failed") return null;
  const target = (
    <button type="button" className="link" onClick={() => onShow(reply.turn)}>
      {t(`statt Nachricht ${reply.turn + 1}`, `instead of message ${reply.turn + 1}`)}
    </button>
  );
  if (reply.state === "withheld")
    return (
      <section className="dock held" aria-label={t("Vorschlag zurückgehalten", "Suggestion held back")}>
        <div className="dock-head">
          <ShieldAlert aria-hidden="true" />
          <b>{t("Vorschlag zurückgehalten", "Suggestion held back")}</b>
        </div>
        <p>
          {t("Er enthielt Angaben, die nicht in Ihren Fakten, im Chat des Kunden oder in den Gesetzesnotizen stehen:", "It contained details that are not in your facts, the customer's messages or the legal notes:")}{" "}
          <b className="made-up">{reply.found.join(", ")}</b>. {t("Ergänzen Sie die Fakten und prüfen Sie noch einmal.", "Add the facts and check again.")}
        </p>
      </section>
    );
  const gaps = /\[[^\]]+\]/.test(value);
  return (
    <section className={`dock${open ? "" : " shut"}`} aria-label={t("Bessere Antwort", "Better reply")}>
      <div className="dock-head">
        <Sparkles aria-hidden="true" />
        <b>{t("Bessere Antwort", "Better reply")}</b> {target}
        <button type="button" className="icon-btn fold" aria-expanded={open} aria-label={open ? t("Vorschlag einklappen", "Collapse suggestion") : t("Vorschlag zeigen", "Show suggestion")} onClick={() => setOpen(!open)}>
          <ChevronDown />
        </button>
      </div>
      {open && (
        <>
          <textarea lang="de" value={value} onChange={(e) => setValue(e.target.value)} aria-label={t("Text der besseren Antwort", "Text of the better reply")} rows={4} />
          <div className="dock-foot">
            <p className="soft">
              {gaps ? t("Füllen Sie die [Klammern] aus.", "Fill in the [brackets].") : t("Ein Vorschlag. Vor dem Senden lesen.", "A suggestion. Read it before sending.")}
            </p>
            {value !== text && (
              <button type="button" className="btn" onClick={() => setValue(text)}>
                <Undo2 aria-hidden="true" /> {t("Zurücksetzen", "Reset")}
              </button>
            )}
            <CopyButton text={() => value} label={t("Antwort kopieren", "Copy reply")} className="btn blue" icon={Copy} />
          </div>
        </>
      )}
    </section>
  );
}
