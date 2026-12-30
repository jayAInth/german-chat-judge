import { rules } from "./rules";
import type { Evidence, Turn } from "./types";

/* Twin of src/chatjudge/evidence.py. test/parity.test.ts holds both to the same answers. */

const SAME: Record<string, string> = { "„": '"', "“": '"', "”": '"', "«": '"', "»": '"', "’": "'", "‘": "'", "–": "-", "—": "-" };
// The same characters that Python counts as white space.
// oxlint-disable-next-line no-control-regex
const SPACE = /^[\t-\r\x1c-\x20\x85\xa0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]$/;

/** Fold quote marks, dashes and white space, and remember where each character came from. */
function normalise(text: string): { out: string[]; origin: number[] } {
  const out: string[] = [];
  const origin: number[] = [];
  Array.from(text).forEach((char, index) => {
    for (const part of char.normalize("NFKC")) {
      let folded = SAME[part] ?? part;
      if (SPACE.test(folded)) {
        if (!out.length || out.at(-1) === " ") continue;
        folded = " ";
      }
      out.push(folded);
      origin.push(index);
    }
  });
  return { out, origin };
}

const strip = (chars: string[]) =>
  Array.from(chars.join("").trim().replace(/^["']+|["']+$/g, "").trim());

/** The span of `quote` in `text`, or null. Wording must match; typography may differ. */
export function locate(quote: string, text: string): [number, number] | null {
  const needle = strip(normalise(quote.normalize("NFC")).out);
  const { out, origin } = normalise(text);
  const whole = needle.join("") === out.join("").trim();
  if (!needle.length || (needle.length < rules.min_quote_chars && !whole)) return null;
  const last = out.length - needle.length;
  for (let at = 0; at <= last; at++) {
    if (needle.every((char, i) => out[at + i] === char)) {
      return [origin[at]!, origin[at + needle.length - 1]! + 1];
    }
  }
  return null;
}

/** Look in the message the model named, then in the others: a wrong number is not a fake quote. */
export function verify(turn: number, quote: string, turns: Turn[]): Evidence {
  const order = turns.map((_, i) => i).sort((a, b) => Number(b === turn) - Number(a === turn));
  for (const index of order) {
    const span = locate(quote, turns[index]!.text);
    if (span) return { turn: index, quote, verified: true, start: span[0], end: span[1] };
  }
  return { turn, quote, verified: false, start: null, end: null };
}
