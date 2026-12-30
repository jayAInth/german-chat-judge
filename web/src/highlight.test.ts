import { expect, test } from 'vitest'
import type { Score } from './data'
import { segments } from './highlight'

const score = (id: string, start: number, end: number, verified = true): Score => ({
  id,
  level: 1,
  status: 'fail',
  finding: '',
  evidence: [{ turn: 0, quote: '', verified, start, end }],
})

test('overlapping quotes and the planted text keep the full text', () => {
  const text = 'Die Frist beträgt nur 7 Tage.'
  const parts = segments(text, 0, [score('legal', 4, 17), score('policy', 10, 28)], 'nur 7 Tage')
  expect(parts.map((part) => part.text).join('')).toBe(text)
  expect(parts.find((part) => part.text === 'beträgt')?.quoted).toEqual(['legal', 'policy'])
  expect(parts.filter((part) => part.planted).map((part) => part.text)).toEqual(['nur 7 Tage'])
})

test('offsets count characters, not UTF-16 units', () => {
  const parts = segments('😀 Guten Tag', 0, [score('tone', 2, 7)], null)
  expect(parts.find((part) => part.quoted.length)?.text).toBe('Guten')
})

test('quotes that are not in the chat, or belong to another turn, are not marked', () => {
  expect(segments('Guten Tag', 0, [score('tone', 0, 5, false)], null)).toHaveLength(1)
  expect(segments('Guten Tag', 1, [score('tone', 0, 5)], null)).toHaveLength(1)
})
