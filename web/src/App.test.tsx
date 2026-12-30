import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { act } from 'react'
import { afterEach, expect, test } from 'vitest'
import { App } from './App'
import { data } from './data'

afterEach(() => {
  cleanup()
  location.hash = ''
})

const open = (hash: string) => {
  location.hash = hash
  render(<App />)
}

test('every page says that this is saved output on invented chats', () => {
  for (const page of ['chats', 'trust', 'gate']) {
    open(`#/${page}`)
    expect(screen.getByText(/Demo with saved model output/)).toBeTruthy()
    cleanup()
  }
})

test('every verified quote is the text at its saved position', () => {
  const bare = (text: string) => text.replace(/[^\p{L}\p{N}]/gu, '')
  let checked = 0
  for (const pair of data.pairs)
    for (const chat of Object.values(pair.chats))
      for (const result of Object.values(chat.results))
        for (const item of result.scores.flatMap((score) => score.evidence)) {
          if (!item.verified || item.start === null || item.end === null) continue
          const marked = Array.from(chat.turns[item.turn]!.text).slice(item.start, item.end).join('')
          expect(bare(marked)).toBe(bare(item.quote))
          checked += 1
        }
  expect(checked).toBeGreaterThan(50)
})

test('the trust page repeats the saved numbers and the limit', () => {
  open('#/trust')
  const { detected } = data.summary.trust.small_all
  expect(screen.getByRole('heading', { level: 2 }).textContent).toContain(
    `${detected.hits} of ${detected.total} planted faults`,
  )
  expect(screen.getByText(/does not measure agreement with people/)).toBeTruthy()
})

test('switching to the clean twin removes the planted fault', async () => {
  open('#/chats/widerruf-01/defective')
  expect(document.querySelector('.transcript .planted')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Clean twin' }))
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
  expect(document.querySelector('.transcript .planted')).toBeNull()
})

test('an unknown address falls back to a chat', () => {
  open('#/chats/nope')
  expect(document.querySelector('.transcript')).toBeTruthy()
})
