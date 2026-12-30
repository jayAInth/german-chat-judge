"use client";
import { Copy, Download, Ellipsis, PencilLine, Trash2 } from "lucide-react";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { type Checked as Row, toCsv, toText } from "@/lib/chat/export";
import { type Found, unmask } from "@/lib/chat/mask";
import { problems } from "@/lib/judge/judge";
import type { Chat, CheckResult } from "@/lib/judge/types";
import { Bar, Bubbles, ResultLine } from "./conversation";
import { useLang } from "./lang";
import { ReplyBox } from "./reply";
import { type Active, Review } from "./review";
import { download, MenuButton } from "./ui";
import { usePlace, useView } from "./view";

/** A finished check: the chat in the middle, the review on the right. Used for own chats and examples. */
export function Checked({ title, sub, chat, result, found = [], event, note, extra, onEdit, editLabel, onDelete, onBack, announce = false }: {
  title: string;
  sub?: ReactNode;
  chat: Chat;
  result: CheckResult;
  found?: Found[];
  event: string;
  note?: ReactNode;
  extra?: ReactNode;
  onEdit: () => void;
  editLabel: string;
  onDelete?: () => void;
  onBack: () => void;
  announce?: boolean;
}) {
  const { t, lang } = useLang();
  const { openSide } = useView();
  const { go, side } = usePlace();
  const [active, setActive] = useState<Active>(null);
  const [copied, setCopied] = useState("");
  const remarks = useMemo(() => problems(result.scores), [result]);
  const reply = result.reply.state === "ok" ? unmask(result.reply.text, found) : "";
  const row: Row = { name: title, chat, result, reply: reply || undefined };
  const phone = () => matchMedia("(max-width: 767px)").matches;

  const show = useCallback(
    (id: string, turn?: number) => {
      setActive((a) => ({ id, turn, n: (a?.n ?? 0) + 1 }));
      // From the review to the chat, or from the chat to the review: on a phone that is the other screen.
      if (phone()) go({ view: turn === undefined ? "side" : null });
      else if (turn === undefined) openSide();
    },
    [go, openSide],
  );
  return (
    <>
      <section className="center" aria-label={t("Chat", "Chat")}>
        <Bar title={title} sub={sub} back={onBack} sideLabel={t("Bewertung ein- oder ausblenden", "Show or hide the review")}>
          {extra}
          <MenuButton
            trigger={
              <button type="button" className="icon-btn" aria-label={t("Aktionen", "Actions")} title={t("Aktionen", "Actions")}>
                <Ellipsis />
              </button>
            }
            items={[
              {
                key: "copy",
                icon: Copy,
                label: t("Ergebnis kopieren", "Copy result"),
                act: () =>
                  void navigator.clipboard.writeText(toText(row, t)).then(
                    () => setCopied(t("Ergebnis kopiert", "Result copied")),
                    () => setCopied(t("Kopieren ging nicht", "Could not copy")),
                  ).then(() => setTimeout(() => setCopied(""), 2_500)),
              },
              { key: "csv", icon: Download, label: t("Als CSV laden", "Download CSV"), act: () => download(t("chat-pruefung.csv", "chat-check.csv"), toCsv([row], lang, t)) },
              ...(onDelete ? (["line", { key: "del", icon: Trash2, label: t("Löschen", "Delete"), danger: true, act: onDelete }] as const) : []),
            ]}
          />
          <button type="button" className="btn dark" onClick={onEdit}>
            <PencilLine aria-hidden="true" /> <span>{editLabel}</span>
          </button>
        </Bar>
        <ResultLine result={result} count={remarks.filter((s) => s.status === "fail").length} />
        <Bubbles chat={chat} remarks={remarks} active={active} onPick={(id) => show(id)} end={<p className="event">{event}</p>} />
        <ReplyBox key={reply} reply={result.reply} text={reply} onShow={(turn) => setActive((a) => ({ id: a?.id ?? "", turn, n: (a?.n ?? 0) + 1 }))} />
        <p className="toast" role="status">
          {copied}
        </p>
      </section>
      <aside className="side" aria-label={t("Bewertung", "Review")}>
        <h1 className="side-title">{`${t("Bewertung", "Review")}: ${title}`}</h1>
        <Review chat={chat} result={result} active={active} onPick={show} announce={announce || side} note={note} onAddFacts={onDelete ? onEdit : undefined} />
      </aside>
    </>
  );
}
