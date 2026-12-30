import type { Score } from './data'

export type Segment = { text: string; quoted: string[]; planted: boolean }

/**
 * Cut a turn into runs of text that share the same marks. Offsets count code points,
 * as Python wrote them, so the text is split the same way here.
 */
export function segments(
  text: string,
  turn: number,
  scores: Score[],
  planted: string | null,
): Segment[] {
  const chars = Array.from(text)
  const quotes = scores.flatMap((score) =>
    score.evidence
      .filter((item) => item.verified && item.turn === turn)
      .map((item) => ({ id: score.id, start: item.start ?? 0, end: item.end ?? 0 })),
  )
  const at = planted ? text.indexOf(planted) : -1
  const plantedStart = at < 0 ? -1 : Array.from(text.slice(0, at)).length
  const plantedEnd = at < 0 ? -1 : plantedStart + Array.from(planted ?? '').length
  const cuts = new Set([0, chars.length])
  for (const quote of quotes) cuts.add(quote.start).add(quote.end)
  if (at >= 0) cuts.add(plantedStart).add(plantedEnd)
  const points = [...cuts].sort((a, b) => a - b)
  return points.slice(0, -1).map((start, index) => ({
    text: chars.slice(start, points[index + 1]).join(''),
    quoted: [...new Set(quotes.filter((q) => q.start <= start && start < q.end).map((q) => q.id))],
    planted: plantedStart <= start && start < plantedEnd,
  }))
}
