import type { Score } from "../judge/types";

/** `numbers` are the remarks that quote this piece, counted from 1. */
export type Piece = { text: string; numbers: number[] };

/** Cuts one message into pieces with the same remarks. Offsets count characters, not UTF-16 units. */
export function pieces(text: string, turn: number, remarks: Score[]): Piece[] {
  const chars = Array.from(text);
  const quotes = remarks.flatMap((score, i) =>
    score.evidence.filter((e) => e.verified && e.turn === turn).map((e) => ({ number: i + 1, start: e.start!, end: e.end! })),
  );
  const cuts = [...new Set([0, chars.length, ...quotes.flatMap((q) => [q.start, q.end])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((start, i) => ({
    text: chars.slice(start, cuts[i + 1]).join(""),
    numbers: [...new Set(quotes.filter((q) => q.start <= start && start < q.end).map((q) => q.number))],
  }));
}
