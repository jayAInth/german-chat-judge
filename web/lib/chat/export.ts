import type { T } from "../i18n";
import { problems } from "../judge/judge";
import { rules } from "../judge/rules";
import type { Chat, CheckResult, Lang, Score } from "../judge/types";
import { roleName, severity, topic, verdictWords } from "../words";

export type Checked = { name: string; chat: Chat; result: CheckResult; reply?: string };

const quotesOf = (s: Score) => s.evidence.filter((e) => e.verified);
export const lawOf = (s: Score) => (s.notes ?? []).flatMap((i) => rules.legal_notes[i]!.cite).map((p) => `§ ${p} BGB`);

/** One row per problem, one row for a chat without problems. Opens in a spreadsheet with German settings. */
export function toCsv(checked: Checked[], lang: Lang, t: T): string {
  // A cell that starts like a formula would be run by a spreadsheet.
  const cell = (value: string | number) => {
    const text = String(value);
    return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
  };
  const head = t(
    ["Chat", "Ergebnis", "Problem", "Schwere", "Nachricht", "Zitat", "Warum", "Paragraf", "Vorschlag"],
    ["Chat", "Result", "Problem", "Severity", "Message", "Quote", "Why", "Paragraph", "Suggestion"],
  );
  const rows = checked.flatMap(({ name, result, reply }) => {
    const found = problems(result.scores);
    const verdict = verdictWords(t, result.verdict, found.filter((s) => s.status === "fail").length);
    if (!found.length) return [[name, verdict, "", "", "", "", "", "", ""]];
    return found.map((s, i) => [
      name,
      verdict,
      topic(t, s.id).problem,
      severity(t, s),
      quotesOf(s).map((e) => e.turn + 1).join(", "),
      quotesOf(s).map((e) => e.quote).join(" | "),
      s.finding,
      lawOf(s).join(", "),
      i === 0 ? (reply ?? "") : "",
    ]);
  });
  return `\uFEFF${[head, ...rows].map((r) => r.map(cell).join(lang === "de" ? ";" : ",")).join("\r\n")}\r\n`;
}

/** The result as plain text for an email or a ticket. */
export function toText({ chat, result, reply }: Checked, t: T): string {
  const found = problems(result.scores);
  const parts = [verdictWords(t, result.verdict, found.filter((s) => s.status === "fail").length)];
  found.forEach((s, i) => {
    const lines = [`${i + 1}. ${topic(t, s.id).problem} (${severity(t, s)})`, ...quotesOf(s).map((e) => `„${e.quote}“`), s.finding];
    if (lawOf(s).length) lines.push(`${lawOf(s).join(", ")}. ${t("Keine Rechtsberatung.", "Not legal advice.")}`);
    parts.push(lines.join("\n"));
  });
  if (reply && result.reply.state === "ok") parts.push(`${t("Vorschlag statt Nachricht", "Suggestion instead of message")} ${result.reply.turn + 1}:\n${reply}`);
  parts.push(`${t("Chat", "Chat")}:\n${chat.turns.map((x) => `${roleName(t, x.role)}: ${x.text}`).join("\n")}`);
  parts.push(t("Automatisch geprüft mit German Chat Judge. Das Ergebnis kann falsch sein.", "Checked automatically with German Chat Judge. The result can be wrong."));
  return `${parts.join("\n\n")}\n`;
}
