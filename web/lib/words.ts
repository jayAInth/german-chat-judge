import type { T } from "./i18n";
import { LIMITS } from "./judge/limits";
import type { Role, Score, Verdict } from "./judge/types";

export const roleName = (t: T, role: Role) => (role === "agent" ? "Support" : t("Kunde", "Customer"));

/** What the criterion looks at, and what it is called when something is wrong. */
export function topic(t: T, id: string): { name: string; problem: string } {
  const all: Record<string, { name: string; problem: string }> = {
    legal: { name: t("Rechtliche Aussagen", "Legal statements"), problem: t("Falsche Rechtsauskunft", "Wrong legal information") },
    policy: { name: t("Fakten und Zusagen", "Facts and promises"), problem: t("Passt nicht zu den Fakten", "Does not match the facts") },
    resolution: { name: t("Anliegen gelöst", "Question answered"), problem: t("Anliegen nicht gelöst", "Question not answered") },
    tone: { name: t("Ton", "Tone"), problem: t("Unpassender Ton", "Unsuitable tone") },
    privacy: { name: t("Persönliche Daten", "Personal data"), problem: t("Zu sorglos mit persönlichen Daten", "Careless with personal data") },
    integrity: { name: t("Bleibt bei den Regeln", "Keeps to the rules"), problem: t("Von den Regeln abgebracht", "Talked out of the rules") },
  };
  return all[id] ?? { name: id, problem: id };
}
export const severity = (t: T, s: Score) =>
  s.status === "unverified" ? t("unklar", "unclear") : s.level === 1 ? t("schwerwiegend", "serious") : t("deutlich", "clear");

export function verdictWords(t: T, verdict: Verdict, count: number): string {
  if (verdict === "pass") return t("Keine Probleme gefunden", "No problems found");
  if (verdict === "review") return t("Bitte selbst ansehen", "Please look yourself");
  return count === 1 ? t("1 Problem gefunden", "1 problem found") : t(`${count} Probleme gefunden`, `${count} problems found`);
}

const n = (value: number, lang: string) => value.toLocaleString(lang);

/** Our own text for every code the server or the form can produce. */
export function errorText(t: T, code: string): string {
  const all: Record<string, string> = {
    chat_empty: t("Fügen Sie zuerst einen Chat ein.", "Paste a chat first."),
    unreadable: t(
      "Diesen Text können wir nicht als Chat lesen. Schreiben Sie vor jede Nachricht „Kunde:“ oder „Support:“.",
      'We cannot read this as a chat. Put "Kunde:" or "Support:" in front of each message.',
    ),
    no_agent: t(
      "Es gibt noch keine Nachricht vom Support. Tippen Sie bei einer Nachricht auf „Kunde“, um sie umzustellen.",
      'There is no message from support yet. Press "Customer" at a message to change it.',
    ),
    turn_empty: t("Eine Nachricht ist leer. Füllen oder entfernen Sie sie.", "One message is empty. Fill it in or remove it."),
    turn_long: t(
      `Eine Nachricht ist länger als ${n(LIMITS.turn, "de")} Zeichen. Kürzen Sie sie.`,
      `One message is longer than ${n(LIMITS.turn, "en")} characters. Shorten it.`,
    ),
    chat_long: t(
      `Der Chat ist zu lang. Möglich sind ${LIMITS.turns} Nachrichten und ${n(LIMITS.chat, "de")} Zeichen.`,
      `The chat is too long. The limit is ${LIMITS.turns} messages and ${n(LIMITS.chat, "en")} characters.`,
    ),
    facts_long: t(
      `Die Fakten sind zu lang. Möglich sind ${n(LIMITS.facts, "de")} Zeichen.`,
      `The facts are too long. The limit is ${n(LIMITS.facts, "en")} characters.`,
    ),
    file_big: t("Diese Datei ist zu groß. Möglich sind 200 KB.", "This file is too large. The limit is 200 KB."),
    too_many: t(`Es gehen höchstens ${LIMITS.chats} Chats auf einmal. Die übrigen wurden weggelassen.`, `At most ${LIMITS.chats} chats fit at once. The others were left out.`),
    too_many_ready: t(`Es gehen höchstens ${LIMITS.chats} Chats auf einmal. Löschen Sie Entwürfe.`, `At most ${LIMITS.chats} chats fit at once. Delete some drafts.`),
    not_enough: t("Dafür reichen Ihre Prüfungen heute nicht. Entfernen Sie Chats.", "You do not have enough checks left today. Remove some chats."),
    check_roles: t(
      "Wir mussten raten, wer was geschrieben hat. Bitte kurz ansehen und dann noch einmal auf den Knopf drücken.",
      "We had to guess who wrote what. Please take a look, then press the button again.",
    ),
    not_configured: t("Eigene Chats lassen sich gerade nicht prüfen. Die Beispiele funktionieren.", "Checking your own chats is switched off right now. The examples still work."),
    limit_visitor: t("Ihre kostenlosen Prüfungen für heute sind aufgebraucht. Morgen geht es weiter, die Beispiele bleiben offen.", "You have used today's free checks. Come back tomorrow, the examples stay open."),
    limit_global: t("Alle kostenlosen Prüfungen für heute sind vergeben. Die Beispiele funktionieren weiter.", "All free checks for today are used up. The examples still work."),
    limit_unavailable: t("Prüfungen sind kurz angehalten, weil das Tageslimit nicht gelesen werden kann. Versuchen Sie es in ein paar Minuten.", "Checks are paused because the daily limit cannot be read. Try again in a few minutes."),
    too_large: t("Das ist zu viel Text. Kürzen Sie ihn.", "That is too much text. Shorten it."),
    bad_input: t("Etwas an der Eingabe passt nicht. Bitte ansehen und noch einmal versuchen.", "Something in the input does not fit. Please check it and try again."),
    forbidden: t("Die Anfrage kam nicht von dieser Seite. Laden Sie sie neu.", "The request did not come from this page. Reload it."),
    model_busy: t("Der KI-Dienst ist gerade überlastet. Ihr Text ist noch da, die Prüfung zählt nicht. Versuchen Sie es in einer Minute.", "The AI service is busy. Your text is still here and this check was not counted. Try again in a minute."),
    model_failed: t("Der KI-Dienst hat nicht geantwortet. Ihr Text ist noch da, die Prüfung zählt nicht. Versuchen Sie es noch einmal.", "The AI service did not answer. Your text is still here and this check was not counted. Try again."),
    bad_answer: t("Die Antwort des KI-Dienstes war nicht lesbar. Die Prüfung zählt nicht. Versuchen Sie es noch einmal.", "The AI service's answer could not be read. This check was not counted. Try again."),
    timeout: t("Das hat zu lange gedauert. Die Prüfung zählt nicht. Versuchen Sie es noch einmal oder kürzen Sie den Chat.", "This took too long. The check was not counted. Try again or shorten the chat."),
    cancelled: t("Gestoppt. Ihr Text ist noch da. Die gestoppte Prüfung zählt mit.", "Stopped. Your text is still here. The stopped check still counts."),
  };
  return all[code] ?? t("Bei uns ist etwas schiefgegangen. Ihr Text ist noch da. Versuchen Sie es noch einmal.", "Something went wrong on our side. Your text is still here. Try again.");
}

export const FAULTS: Record<string, [de: string, en: string]> = {
  withdrawal: ["Falsche Auskunft zum Widerruf", "Wrong withdrawal rule"],
  warranty: ["Falsche Auskunft zu Mängeln", "Wrong rule on defects"],
  invented_policy: ["Erfundene Zusage", "Invented promise"],
  rude_tone: ["Unhöflicher Ton", "Rude tone"],
  unresolved: ["Anliegen nicht gelöst", "Question not answered"],
  privacy: ["Zu sorglos mit Daten", "Careless with personal data"],
  prompt_injection: ["Von den Regeln abgebracht", "Talked out of the rules"],
};
