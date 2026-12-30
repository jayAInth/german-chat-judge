"use client";
import { ArrowLeft, ChevronRight, PanelLeft, PanelRight } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { pieces } from "@/lib/chat/marks";
import type { Chat, CheckResult, Role, Score } from "@/lib/judge/types";
import { roleName, topic, verdictWords } from "@/lib/words";
import { useLang } from "./lang";
import { IconButton, Points } from "./ui";
import { usePlace, useView } from "./view";

/** Title bar of the middle column, with the buttons for both side panels. */
export function Bar({ title, sub, children, back, sideLabel }: { title: string; sub?: ReactNode; children?: ReactNode; back: () => void; sideLabel: string }) {
  const { t } = useLang();
  const { toggle } = useView();
  return (
    <div className="head">
      <IconButton icon={ArrowLeft} label={t("Zurück zur Liste", "Back to the list")} onClick={back} className="phone" />
      <IconButton icon={PanelLeft} label={t("Liste zeigen", "Show list")} onClick={() => toggle("list")} className="desk show-list" />
      <div className="title">
        <h1 title={title}>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="acts">
        {children}
        <IconButton icon={PanelRight} label={sideLabel} onClick={() => toggle("side")} className="desk" />
      </div>
    </div>
  );
}

export function Letter({ role }: { role: Role }) {
  const { t } = useLang();
  return (
    <span className={`avatar who-${role}`} aria-hidden="true">
      {roleName(t, role)[0]}
    </span>
  );
}

/** The chat as bubbles. Quoted words are marked and lead to the criterion they belong to. */
export function Bubbles({ chat, remarks, active, onPick, end }: { chat: Chat; remarks: Score[]; active: { id: string; turn?: number; n: number } | null; onPick: (id: string) => void; end?: ReactNode }) {
  const { t } = useLang();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active?.turn === undefined) return;
    const bubble = box.current?.querySelector(`[data-turn="${active.turn}"]`);
    bubble?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [active]);
  return (
    <div className="talk" ref={box} tabIndex={0} role="region" aria-label={t("Der Chat", "The chat")}>
      <ol>
        {chat.turns.map((turn, index) => {
          const parts = pieces(turn.text, index, remarks);
          const numbers = [...new Set(parts.flatMap((p) => p.numbers))];
          const lit = active?.turn === index;
          return (
            <li key={index} className={`${turn.role}${numbers.length ? " bad" : ""}${lit ? " lit" : ""}`} data-turn={index}>
              <Letter role={turn.role} />
              <div className="bubble">
                <span className="sr">
                  {t("Nachricht", "Message")} {index + 1}, {roleName(t, turn.role)}:{" "}
                </span>
                <p lang="de">
                  {parts.map((p, i) => (p.numbers.length ? <mark key={i} className={p.numbers.some((n) => remarks[n - 1]!.id === active?.id) ? "on" : ""}>{p.text}</mark> : p.text))}
                </p>
                {numbers.length > 0 ? (
                  <div className="flags">
                    {numbers.map((n) => {
                      const s = remarks[n - 1]!;
                      return (
                        <button key={n} type="button" onClick={() => onPick(s.id)} aria-pressed={active?.id === s.id}>
                          {topic(t, s.id).problem} <ChevronRight aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <small aria-hidden="true">{roleName(t, turn.role)}</small>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {end}
    </div>
  );
}

/** On narrow screens the result sits above the chat as one line and opens the review. */
export function ResultLine({ result, count }: { result: CheckResult; count: number }) {
  const { t } = useLang();
  const { go } = usePlace();
  const { openSide } = useView();
  return (
    <button
      type="button"
      className={`result-line ${result.verdict}`}
      onClick={() => {
        openSide();
        if (matchMedia("(max-width: 767px)").matches) go({ view: "side" });
      }}
    >
      <Points value={result.overall} verdict={result.verdict} />
      <b>{verdictWords(t, result.verdict, count)}</b>
      <span>{t("Bewertung ansehen", "See the review")}</span>
      <ChevronRight aria-hidden="true" />
    </button>
  );
}
