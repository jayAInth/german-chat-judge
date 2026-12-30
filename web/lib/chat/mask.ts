import type { Chat } from "../judge/types";

/* Runs in the browser. Finds obvious patterns only: it cannot know names, addresses or unusual formats. */

export type Kind = "email" | "iban" | "phone" | "order";
export type Found = { kind: Kind; original: string; token: string };

const TOKEN: Record<Kind, string> = { email: "E-Mail", iban: "IBAN", phone: "Telefon", order: "Nummer" };
const ORDER_WORD = String.raw`(?:bestell|auftrags?|rechnungs?|kunden|sendungs?|paket|tracking|order|invoice|vorgangs?|ticket|retouren?)`;
// The order matters: an IBAN contains digit groups that would also look like a phone number.
const PATTERNS: [Kind, RegExp][] = [
  ["email", /[\p{L}\d._%+-]+@[\p{L}\d-]+(?:\.[\p{L}\d-]+)+/gu],
  ["iban", /(?<![\p{L}\d])[A-Z]{2}\d{2}(?: ?[A-Z\d]{4}){2,7}(?: ?[A-Z\d]{1,4})?(?![\p{L}\d])/gu],
  // "Bestellnummer: 48213", "Bestellung Nr. AB-48213", "Kundennummer lautet 48213"
  ["order", new RegExp(String.raw`(?<=${ORDER_WORD}\p{L}*[\s.:#-]{1,3}(?:(?:nr|nummer|number|no|id|ist|lautet|is)[\s.:#-]{1,3}){0,2})(?=[A-Z\d/-]*\d{3})[A-Z\d]+(?:[-/][A-Z\d]+)*(?![\p{L}\d]|[.,]\d)`, "giu")],
  ["phone", /(?<![\p{L}\d.,/-])(?:\+\d{1,3}|00\d{2}|0\d)(?:[\s()/-]{0,3}\d){6,13}(?![\p{L}\d]|[.,]\d)/gu],
  // Codes such as KR-48213 or #48213, and long numbers without a word before them.
  ["order", /(?<![\p{L}\d.,-])(?:#\d{4,}|[A-Z]{1,4}-?\d{4,}(?:-\d+)*|\d{6,})(?![\p{L}\d]|[.,]\d)/gu],
];

const letter = (n: number): string => (n >= 26 ? letter(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + (n % 26));
const key = (kind: Kind, text: string) => `${kind}:${text.replace(/[\s()/-]/g, "").toLowerCase()}`;

/** Replaces the same value by the same token everywhere, in the chat and in the facts. */
export function mask(chat: Chat): { chat: Chat; found: Found[] } {
  const found = new Map<string, Found>();
  const clean = (input: string) => {
    let text = input;
    for (const [kind, pattern] of PATTERNS) {
      text = text.replace(pattern, (original: string) => {
        const id = key(kind, original);
        let item = found.get(id);
        if (!item) {
          const count = [...found.values()].filter((f) => f.kind === kind).length;
          found.set(id, (item = { kind, original, token: `[${TOKEN[kind]} ${letter(count)}]` }));
        }
        return item.token;
      });
    }
    return text;
  };
  const turns = chat.turns.map((t) => ({ role: t.role, text: clean(t.text) }));
  return { chat: { turns, facts: clean(chat.facts) }, found: [...found.values()] };
}

/** Puts the originals back into a suggested message, on the visitor's own screen. */
export const unmask = (text: string, found: Found[]) => found.reduce((t, f) => t.replaceAll(f.token, f.original), text);
