import { rules } from "./rules";
import type { Chat } from "./types";

/* Finds numbers, dates, order ids and contact details in a suggested message that nobody gave us. */

type Item =
  | { kind: "date"; day: number; month: number; year?: number; text: string }
  | { kind: "number"; value: number; unit?: string; text: string }
  | { kind: "verbatim"; key: string; text: string };

const MONTHS = ["jan", "feb", "mär|mar", "apr", "mai|may", "jun", "jul", "aug", "sep", "okt|oct", "nov", "dez|dec"];
const MONTH = MONTHS.join("|");
const WORDS: Record<string, number> = {
  zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, vierzehn: 14,
  zwanzig: 20, dreißig: 30, fünfzig: 50, hundert: 100,
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fourteen: 14, thirty: 30,
};
const UNITS: [string, RegExp][] = [
  ["money", /^(?:€|eur\b|euro\b)/i],
  ["percent", /^(?:%|prozent|percent)/i],
  ["workday", /^(?:werktag|arbeitstag|working day|business day)/i],
  ["day", /^(?:tag|tägig|day)/i],
  ["week", /^(?:woche|wöchig|week)/i],
  ["month", /^(?:monat|month)/i],
  ["year", /^(?:jahr|jährig|year)/i],
  ["hour", /^(?:stunde|stündig|hour)/i],
  ["minute", /^(?:minute|minütig)/i],
];
const NUMBER = String.raw`\d+(?:[.,]\d+)*`;

/** "1.234,50" and "1,234.50" are the same amount; "4.90" and "4,90" too. */
function toNumber(text: string): number {
  const parts = text.split(/[.,]/);
  const last = parts.at(-1)!;
  return parts.length > 1 && last.length !== 3 ? Number(`${parts.slice(0, -1).join("")}.${last}`) : Number(parts.join(""));
}
function unitAt(rest: string): string | undefined {
  // "2-4 Werktage": the first number has the unit of the second.
  const tail = rest.replace(new RegExp(String.raw`^\s*(?:-|–|bis|to|oder|or|und|and)\s*(?:${NUMBER})`, "i"), "").replace(/^[\s-]+/, "");
  return UNITS.find(([, pattern]) => pattern.test(tail))?.[0];
}
const year = (y?: string) => (y ? Number(y.length === 2 ? `20${y}` : y) : undefined);

export function extract(input: string): Item[] {
  const items: Item[] = [];
  let text = input.normalize("NFC");
  const take = (pattern: RegExp, make: (m: RegExpExecArray) => Item | null) => {
    text = text.replace(pattern, (...args) => {
      const groups = args.slice(0, args.findIndex((a, i) => i > 0 && typeof a === "number"));
      const item = make(Object.assign(groups, { index: 0, input: text }) as unknown as RegExpExecArray);
      if (!item) return groups[0] as string;
      items.push(item);
      // Same length and no letters, so neighbours keep their distance.
      return "|".repeat(String(groups[0]).length);
    });
  };
  const verbatim = (m: RegExpExecArray): Item => ({ kind: "verbatim", key: m[0].toLowerCase(), text: m[0] });
  const date = (d: string, m: number, y: string | undefined, whole: string): Item | null =>
    Number(d) >= 1 && Number(d) <= 31 && m >= 1 && m <= 12 ? { kind: "date", day: Number(d), month: m, year: year(y), text: whole.trim() } : null;

  take(/[^\s<>(]+@\S+\.\w+|(?:https?:\/\/|www\.)\S+[\w/]/gi, verbatim);
  take(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m) => date(m[3]!, Number(m[2]), m[1], m[0]));
  take(/(?<![\d.,])(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2})(?!\d))?/g, (m) => date(m[1]!, Number(m[2]), m[3], m[0]));
  take(new RegExp(String.raw`(?<!\d)(\d{1,2})\.?\s+(${MONTH})[a-zä]*\.?(?:\s+(\d{4}))?(?![\p{L}])`, "giu"), (m) =>
    date(m[1]!, MONTHS.findIndex((x) => x.split("|").includes(m[2]!.toLowerCase())) + 1, m[3], m[0]));
  take(/(?<![\p{L}\d])(?:(?=[A-Z0-9/_-]*\d)(?=[A-Z0-9/_-]*[A-Z])[A-Z0-9]+(?:[-/_][A-Z0-9]+)*|\d{5,})(?![\p{L}\d]|[.,]\d)/gu, (m) =>
    m[0].length >= 4 ? verbatim(m) : null);

  for (const m of text.matchAll(new RegExp(String.raw`(?<![\p{L}\d])(€\s*)?(${NUMBER})`, "gu"))) {
    const unit = m[1] ? "money" : unitAt(text.slice(m.index + m[0].length));
    items.push({ kind: "number", value: toNumber(m[2]!), unit, text: shown(text, m.index, m[0], unit) });
  }
  for (const m of text.matchAll(/(?<!\p{L})(\p{L}+)(?!\p{L})/gu)) {
    const word = m[1]!.toLowerCase();
    const unit = unitAt(text.slice(m.index + word.length));
    // "ein" is mostly an article. Only "ein Jahr" and the like is a number.
    const value = WORDS[word] ?? (/^(?:ein(?:e[mnrs]?)?|one)$/.test(word) && unit ? 1 : undefined);
    if (value) items.push({ kind: "number", value, unit, text: shown(text, m.index, m[0], unit) });
  }
  return items;
}
function shown(text: string, at: number, token: string, unit?: string): string {
  if (!unit) return token.trim();
  return (text.slice(at + token.length).match(/^[\s-]*[^\s,.;:!?]+/)?.[0] ?? "").replace(/^/, token).trim();
}

const inDays: Record<string, number> = { day: 1, week: 7 };
const inMonths: Record<string, number> = { month: 1, year: 12 };
function sameNumber(a: Extract<Item, { kind: "number" }>, b: Item): boolean {
  if (b.kind !== "number") return false;
  if (!a.unit || !b.unit || a.unit === b.unit) return a.value === b.value;
  for (const scale of [inDays, inMonths]) {
    const [x, y] = [scale[a.unit], scale[b.unit]];
    if (x && y) return a.value * x === b.value * y;
  }
  return false;
}

/** Everything in `reply` that is not in the facts, the legal notes or the customer's own messages. */
export function invented(reply: string, chat: Chat): string[] {
  const notes = [...rules.rubric.references, ...rules.legal_notes.map((n) => n.de)].join("\n").replace(/\([^)]*§[^)]*\)/g, "");
  const given = [chat.facts, ...chat.turns.filter((t) => t.role === "customer").map((t) => t.text)].join("\n");
  const known = [...extract(given), ...extract(notes)];
  const plain = given.toLowerCase();
  // The notes name paragraphs for the person who reads the result. A chat message should not quote law.
  const law = [...reply.matchAll(/§+\s*\d+[a-z]?/g)].map((m) => m[0]);
  const bad = extract(reply.replace(/§+\s*\d+[a-z]?/g, "|")).filter((item) => {
    if (item.kind === "verbatim") return !plain.includes(item.key);
    if (item.kind === "date")
      return !known.some((k) => k.kind === "date" && k.day === item.day && k.month === item.month && (!k.year || !item.year || k.year === item.year));
    return !(item.value === 1 && !item.unit) && !known.some((k) => sameNumber(item, k));
  });
  return [...new Set([...law, ...bad.map((b) => b.text)])];
}
