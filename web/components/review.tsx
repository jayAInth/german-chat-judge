"use client";
import { ArrowLeft, ArrowUpRight, ChevronDown, CornerDownLeft } from "lucide-react";
import { Tabs } from "radix-ui";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { problems } from "@/lib/judge/judge";
import { rules } from "@/lib/judge/rules";
import type { Chat, CheckResult, Score } from "@/lib/judge/types";
import { severity, topic, verdictWords } from "@/lib/words";
import { useLang } from "./lang";
import { IconButton, STATUS_ICON, VERDICT_ICON } from "./ui";
import { usePlace } from "./view";

export type Active = { id: string; turn?: number; n: number } | null;

const lawUrl = (paragraph: string) => `https://www.gesetze-im-internet.de/bgb/__${paragraph}.html`;

/** Head of the right panel. On phones the panel is its own screen with a way back. */
export function SideHead({ children }: { children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className="head">
      <IconButton icon={ArrowLeft} label={t("Zurück zum Chat", "Back to the chat")} onClick={() => history.back()} className="phone" />
      {children}
    </div>
  );
}

/** The score card: overall result, then every criterion with its level, reason and the quoted words. */
export function Review({ chat, result, active, onPick, announce, note, onAddFacts }: { chat: Chat; result: CheckResult; active: Active; onPick: (id: string, turn?: number) => void; announce: boolean; note?: ReactNode; onAddFacts?: () => void }) {
  const { t, lang } = useLang();
  const heading = useRef<HTMLHeadingElement>(null);
  const [tab, setTab] = useState("review");
  const remarks = problems(result.scores);
  const [open, setOpen] = useState<string[]>(() => remarks.map((s) => s.id));
  const { side } = usePlace();
  useEffect(() => {
    if (announce) heading.current?.focus({ preventScroll: true });
  }, [announce, side]);
  useEffect(() => {
    if (!active) return;
    setTab("review");
    setOpen((o) => (o.includes(active.id) ? o : [...o, active.id]));
    requestAnimationFrame(() => document.getElementById(`criterion-${active.id}`)?.scrollIntoView({ block: "nearest" }));
  }, [active]);

  const proven = remarks.filter((s) => s.status === "fail").length;
  const Icon = VERDICT_ICON[result.verdict];
  const unchecked = result.scores.filter((s) => s.status === "unchecked");
  const fine = result.scores.filter((s) => s.status === "pass");
  const number = result.overall.toLocaleString(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const row = (s: Score) => (
    <Criterion
      key={s.id}
      s={s}
      lang={result.lang}
      open={open.includes(s.id)}
      active={active?.id === s.id}
      toggle={() => setOpen((o) => (o.includes(s.id) ? o.filter((x) => x !== s.id) : [...o, s.id]))}
      onPick={onPick}
    />
  );
  return (
    <Tabs.Root value={tab} onValueChange={setTab} className="side-in">
      <SideHead>
        <Tabs.List className="tabs" aria-label={t("Bewertung und Fakten", "Review and facts")}>
          <Tabs.Trigger value="review">{t("Bewertung", "Review")}</Tabs.Trigger>
          <Tabs.Trigger value="facts">{t("Fakten", "Facts")}</Tabs.Trigger>
        </Tabs.List>
      </SideHead>
      <Tabs.Content value="review" className="side-body" tabIndex={-1}>
        <div className={`total ${result.verdict}`}>
          <Icon aria-hidden="true" />
          <h2 ref={heading} tabIndex={-1}>
            {verdictWords(t, result.verdict, proven)}
          </h2>
          <span className="sum">
            <b>{number}</b> {t("von 4", "of 4")}
          </span>
        </div>
        {note}
        <p className="soft">
          {result.verdict === "pass"
            ? t("Eine automatische Prüfung kann etwas übersehen.", "An automatic check can miss things.")
            : t("Eine automatische Prüfung kann sich irren. Lesen Sie das Zitat dazu.", "An automatic check can be wrong. Read the quote with it.")}
          {result.lang !== lang && ` ${result.lang === "de" ? "The reasons were written in German." : "Die Begründungen wurden auf Englisch geschrieben."}`}
        </p>
        <div className="card">
          {remarks.map(row)}
          {unchecked.map((s) => (
            <div key={s.id} className="crit unchecked">
              <div className="crit-head">
                <STATUS_ICON.unchecked aria-hidden="true" />
                <span>
                  {topic(t, s.id).name} <em>{t("nicht geprüft", "not checked")}</em>
                </span>
              </div>
              <div className="crit-body">
                <p>
                  {t(
                    "Dafür fehlen Fakten: Zusagen, Preise, Lieferzeiten und Produktangaben sind offen. Offen ist auch, ob der Support die Person vor einer Auskunft hätte prüfen müssen.",
                    "The facts for this are missing: promises, prices, delivery times and product claims stay open. It is also open whether support should have verified the person first.",
                  )}
                </p>
                {onAddFacts && (
                  <button type="button" className="btn" onClick={onAddFacts}>
                    {t("Fakten ergänzen", "Add facts")}
                  </button>
                )}
              </div>
            </div>
          ))}
          {fine.map(row)}
        </div>
        {result.reply.state === "failed" && <p className="soft">{t("Ein Antwortvorschlag kam diesmal nicht zustande. Die Prüfung selbst ist vollständig.", "No reply could be suggested this time. The check itself is complete.")}</p>}
      </Tabs.Content>
      <Tabs.Content value="facts" className="side-body" tabIndex={-1}>
        {chat.facts ? (
          <p className="facts-text" lang="de">
            {chat.facts}
          </p>
        ) : (
          <p className="soft">{t("Für diesen Chat wurden keine Fakten angegeben.", "No facts were given for this chat.")}</p>
        )}
      </Tabs.Content>
    </Tabs.Root>
  );
}

function Criterion({ s, lang, open, active, toggle, onPick }: { s: Score; lang: string; open: boolean; active: boolean; toggle: () => void; onPick: (id: string, turn?: number) => void }) {
  const { t } = useLang();
  const Icon = STATUS_ICON[s.status];
  const bad = s.status === "fail" || s.status === "unverified";
  const notes = (s.notes ?? []).map((i) => rules.legal_notes[i]!);
  return (
    <section className={`crit ${s.status}${active ? " active" : ""}`} id={`criterion-${s.id}`}>
      <h3>
        <button type="button" className="crit-head" aria-expanded={open} onClick={toggle}>
          <Icon aria-hidden="true" />
          <span>
            {bad ? topic(t, s.id).problem : topic(t, s.id).name} {bad ? <em>{severity(t, s)}</em> : s.level === 3 && <em>{t("Kleinigkeit", "small remark")}</em>}
          </span>
          <b aria-label={t(`${s.level} von 4`, `${s.level} of 4`)}>{s.level}/4</b>
          <ChevronDown aria-hidden="true" className="turn" />
        </button>
      </h3>
      {open && (
        <div className="crit-body">
          <p lang={lang}>{s.finding}</p>
          {s.status === "unverified" && (
            <p className="soft">
              {t("Das genannte Zitat steht so nicht im Chat. Deshalb zählt der Punkt nicht als Problem. Bitte selbst ansehen.", "The quote given is not in the chat. So this does not count as a problem. Please look yourself.")}
            </p>
          )}
          {s.evidence.map((e, i) =>
            e.verified ? (
              <button key={i} type="button" className="quote" onClick={() => onPick(s.id, e.turn)} title={t("Im Chat zeigen", "Show in the chat")}>
                <span lang="de">„{e.quote}“</span>
                <small>
                  <CornerDownLeft aria-hidden="true" /> {t("Nachricht", "Message")} {e.turn + 1}
                </small>
              </button>
            ) : (
              <p key={i} className="quote gone">
                <span lang="de">„{e.quote}“</span>
                <small>{t("nicht im Chat gefunden", "not found in the chat")}</small>
              </p>
            ),
          )}
          {s.id === "legal" && bad && (
            <div className="law">
              {notes.map((n) => (
                <p key={n.de}>
                  {t(n.de, n.en)}{" "}
                  {n.cite.map((p) => (
                    <a key={p} href={lawUrl(p)} target="_blank" rel="noreferrer">
                      § {p} BGB <ArrowUpRight aria-hidden="true" />
                    </a>
                  ))}
                </p>
              ))}
              {!notes.length && <p>{t("Kein Paragraf aus unseren Notizen passt dazu. Lassen Sie es nachprüfen.", "No paragraph in our notes fits this. Have it verified.")}</p>}
              <p className="soft">{t("Keine Rechtsberatung.", "Not legal advice.")}</p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
