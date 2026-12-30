import type { Role, Turn } from "../judge/types";

/* Reads pasted or uploaded chats in the browser. When it has to guess who said what, it says so. */

export type ReadTurn = Turn & { speaker?: string };
export type ReadChat = {
  name?: string;
  facts?: string;
  turns: ReadTurn[];
  /** The roles are a guess, so a person has to look before anything is sent. */
  unsure: boolean;
};

const AGENT = /agent|support|service|mitarbeiter|berater|bot\b|assist|kundendienst|shop|team|system|admin|händler|verkäufer/i;
const CUSTOMER = /kund(?:e|in)\b|customer|client|user|besucher|visitor|gast|guest|käufer|nutzer|anfragende/i;
/** Words that stand before a colon inside a message. */
const NOT_A_NAME =
  /^(?:hinweis|achtung|wichtig|info|bestell\S*|order\S*|auftrags\S*|rechnungs\S*|kunden(?:nummer|nr)\S*|sendungs\S*|tracking\S*|artikel\S*|betreff|datum|adresse|anschrift|ps|p\.s\.|preis|betrag|summe|link|telefon\S*|tel|handy|e-?mail\S*|name|größe|farbe|menge|zeit|uhrzeit|versand\S*|lieferung|iban|bic|code|grund|frage|antwort|https?|www|note|subject|date|address|price|phone|size|color)$/i;
const GREETING = /willkommen|(?:wie|womit) (?:kann|darf) ich (?:ihnen|dir|euch)|mein name ist|sie sprechen mit|how can i help/i;

const TIME = String.raw`(?:\d{1,2}[./]\d{1,2}[./]\d{2,4}|\d{4}-\d\d-\d\d)?[,T ]*\d{1,2}:\d{2}(?::\d{2})?(?: ?[AP]M| Uhr)?`;
const LABEL = String.raw`(?<name>\p{L}[\p{L}\d .'’_()/&-]{0,39}?)`;
/** "Kunde: text", "[12.03.2026, 10:15] Kunde: text", "10:15 - Kunde: text", "Kunde (10:15): text" */
const LINE = new RegExp(String.raw`^\s*(?:[*_>-]\s*)*(?:\[?${TIME}\]?\s*(?:-\s*)?)?${LABEL}\s*(?:[(\[]?${TIME}[)\]]?)?\s*(?:\*\*)?:(?:\*\*)?(?:\s+(?<text>.*))?$`, "u");
/** "Kunde 10:15" alone on a line, the message follows below. */
const HEAD = new RegExp(String.raw`^\s*${LABEL}\s*[,|·-]?\s*[(\[]?${TIME}[)\]]?\s*$`, "u");
const RULE = /^\s*(?:[-=*_#]{3,}|#+\s*(?:chat|gespräch|conversation)\b.*|(?:chat|gespräch|conversation)\s*(?:nr\.?\s*)?\d+\s*:?)\s*$/i;

const label = (line: string) => {
  const m = LINE.exec(line);
  const name = m?.groups?.name?.trim();
  return name && !NOT_A_NAME.test(name) ? { name, text: m!.groups!.text?.trim() ?? "" } : null;
};

/** Every chat in a pasted text or a file. An empty list means that nothing could be read. */
export function readChats(input: string): ReadChat[] {
  const text = input.replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "");
  if (/^\s*[[{]\s*["{[\]}]/.test(text)) return readJson(text);
  const parts: string[][] = [[]];
  for (const line of text.split("\n")) {
    if (RULE.test(line)) parts.push([]);
    else parts.at(-1)!.push(line);
  }
  return parts.map((lines) => readText(lines)).filter((c) => c.turns.length > 0);
}

function readText(lines: string[]): ReadChat {
  const seen = new Map<string, number>();
  for (const line of lines) {
    const name = label(line)?.name ?? HEAD.exec(line)?.groups?.name?.trim();
    if (name) seen.set(name, (seen.get(name) ?? 0) + 1);
  }
  const first = lines.find((l) => l.trim()) ?? "";
  const opens = Boolean(label(first) || HEAD.test(first));
  // A colon in the middle of a chat may belong to a sentence. A speaker is a known word, opens the chat, comes twice, or looks like a name.
  const isSpeaker = (name: string) =>
    AGENT.test(name) || CUSTOMER.test(name) || seen.get(name)! > 1 || label(first)?.name === name || /^(?:\p{Lu}[\p{L}'’.-]*\s?){1,3}(?:\(.*\))?$/u.test(name);
  if (opens) {
    const turns: ReadTurn[] = [];
    for (const line of lines) {
      const found = label(line);
      const head = !found && HEAD.exec(line)?.groups?.name?.trim();
      if (found && isSpeaker(found.name)) turns.push({ role: "customer", speaker: found.name, text: found.text });
      else if (head && isSpeaker(head)) turns.push({ role: "customer", speaker: head, text: "" });
      else if (turns.length) turns.at(-1)!.text += `\n${line}`;
    }
    return withRoles(turns.map((t) => ({ ...t, text: t.text.trim() })).filter((t) => t.text));
  }
  const all = lines.join("\n");
  const blocks = all.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const texts = blocks.length > 1 ? blocks : lines.map((l) => l.trim()).filter(Boolean);
  const start = GREETING.test(texts[0] ?? "") ? 1 : 0;
  return { turns: texts.map((t, i) => ({ role: (i + start) % 2 ? "agent" : "customer", text: t })), unsure: true };
}

/** Decide for each speaker. Certain only if the names say it. */
function withRoles(turns: ReadTurn[]): ReadChat {
  const names = [...new Set(turns.map((t) => t.speaker!))];
  const roles = new Map<string, Role>();
  for (const name of names) {
    if (AGENT.test(name)) roles.set(name, "agent");
    else if (CUSTOMER.test(name)) roles.set(name, "customer");
  }
  const known = new Set(roles.values());
  let unsure = false;
  for (const name of names.filter((n) => !roles.has(n))) {
    if (known.size) roles.set(name, known.has("customer") ? "agent" : "customer");
    else {
      unsure = true;
      const greets = turns.some((t) => t.speaker === name && GREETING.test(t.text));
      const otherGreets = turns.some((t) => t.speaker !== name && GREETING.test(t.text));
      roles.set(name, greets || (!otherGreets && name !== names[0]) ? "agent" : "customer");
    }
  }
  if (names.length > 2 && [...roles.keys()].some((n) => !AGENT.test(n) && !CUSTOMER.test(n))) unsure = true;
  return { turns: turns.map((t) => ({ ...t, role: roles.get(t.speaker!)! })), unsure };
}

function readJson(text: string): ReadChat[] {
  let values: unknown[];
  try {
    values = [JSON.parse(text)].flat();
  } catch {
    try {
      values = text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown);
    } catch {
      return [];
    }
  }
  const single = values.map(toTurn);
  if (single.length && single.every((t) => t)) return [fromTurns(single as ReadTurn[])];
  return values.flatMap((v) => {
    const o = (typeof v === "object" && v ? v : {}) as Record<string, unknown>;
    const list = Array.isArray(v) ? v : [o.turns, o.messages, o.chat, o.conversation].find(Array.isArray);
    const turns = (list ?? []).map(toTurn).filter((t: ReadTurn | null): t is ReadTurn => t !== null);
    if (!turns.length) return [];
    const string = (x: unknown) => (typeof x === "string" && x.trim() ? x.trim() : undefined);
    return [{ ...fromTurns(turns), name: string(o.id) ?? string(o.name), facts: string(o.facts) }];
  });
}
function toTurn(value: unknown): ReadTurn | null {
  if (typeof value !== "object" || value === null) return null;
  const o = value as Record<string, unknown>;
  const speaker = [o.role, o.speaker, o.sender, o.author, o.from, o.name].find((x) => typeof x === "string") as string | undefined;
  const text = [o.text, o.content, o.message, o.body].find((x) => typeof x === "string") as string | undefined;
  return speaker && text?.trim() ? { role: "customer", speaker, text: text.trim() } : null;
}
const fromTurns = (turns: ReadTurn[]) => withRoles(turns);
