import { useState } from 'react'
import { criterion, data, FAULTS, type ModelKey, type Pair, type Variant } from './data'
import { Level, Transcript, Verdict } from './parts'

const outcome = (pair: Pair, variant: Variant, model: ModelKey) => {
  const result = pair.chats[variant].results[model]
  if (!result) return ''
  if (variant === 'clean') return result.verdict === 'fail' ? 'false alarm' : ''
  const target = result.scores.find((score) => score.id === pair.criterion)
  return target?.status === 'fail' ? '' : 'missed'
}

export function Chats({ path }: { path: string[] }) {
  const pair = data.pairs.find((item) => item.id === path[0]) ?? data.pairs[1] ?? data.pairs[0]!
  const variant: Variant = path[1] === 'clean' ? 'clean' : 'defective'
  const [wanted, setModel] = useState<ModelKey>('small')
  const [focus, setFocus] = useState<string | null>(null)
  const chat = pair.chats[variant]
  const model: ModelKey = chat.results[wanted] ? wanted : 'small'
  const result = chat.results[model]!
  const active = result.scores.some((score) => score.id === focus) ? focus : null
  const shown = active
    ? result.scores.filter((score) => score.id === active)
    : result.scores.filter((score) => score.status !== 'pass')
  const go = (id: string, next: Variant) => {
    setFocus(null)
    location.hash = `#/chats/${id}/${next}`
  }

  return (
    <div className="chats">
      <nav className="cases" aria-label="Scenarios">
        <label className="picker">
          Scenario
          <select value={pair.id} onChange={(event) => go(event.target.value, variant)}>
            {data.pairs.map((item) => (
              <option key={item.id} value={item.id}>
                {item.id} - {FAULTS[item.fault]}
              </option>
            ))}
          </select>
        </label>
        <div className="list">
          {Object.entries(FAULTS).map(([fault, name]) => (
            <section key={fault}>
              <h3>{name}</h3>
              <ul>
                {data.pairs
                  .filter((item) => item.fault === fault)
                  .map((item) => {
                    const notes = [
                      outcome(item, 'defective', 'small'),
                      outcome(item, 'clean', 'small'),
                    ].filter(Boolean)
                    return (
                      <li key={item.id}>
                        <a
                          href={`#/chats/${item.id}/${variant}`}
                          aria-current={item.id === pair.id ? 'page' : undefined}
                          onClick={() => setFocus(null)}
                        >
                          {item.id}
                          {notes.length > 0 && <em>{notes.join(', ')}</em>}
                        </a>
                      </li>
                    )
                  })}
              </ul>
            </section>
          ))}
        </div>
      </nav>

      <article className="chat">
        <header>
          <h2>{FAULTS[pair.fault]}</h2>
          <p className="meta">
            {pair.id}, {pair.subtle ? 'subtle' : 'plain'} fault, checked against {pair.source}
          </p>
          <div className="controls">
            <fieldset>
              <legend>Chat</legend>
              {(['defective', 'clean'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === variant}
                  onClick={() => go(pair.id, item)}
                >
                  {item === 'clean' ? 'Clean twin' : 'With planted fault'}
                </button>
              ))}
            </fieldset>
            <fieldset>
              <legend>Judge</legend>
              {(['small', 'medium'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === model}
                  disabled={!chat.results[item]}
                  onClick={() => setModel(item)}
                >
                  {data.models[item]}
                  {!chat.results[item] && ' (not run here)'}
                </button>
              ))}
            </fieldset>
          </div>
        </header>
        <Transcript
          turns={chat.turns}
          scores={shown}
          planted={variant === 'defective' ? pair.planted : null}
        />
        <p className="key">
          <mark>Marked</mark> text is a quote from the judge that was found in the chat.
          {variant === 'defective' && (
            <>
              {' '}
              <span className="planted">Underlined</span> text is the planted fault. The judge was
              not told about it.
            </>
          )}
        </p>
        <details>
          <summary>What the judge knew about the shop and the order</summary>
          <pre>{`${pair.order}\n\n${data.shop}`}</pre>
        </details>
      </article>

      <aside className="scores" aria-label="Scores">
        <header>
          <h2>Scores</h2>
          <Verdict result={result} />
        </header>
        <ul>
          {result.scores.map((score) => {
            const rule = criterion(score.id)
            return (
              <li key={score.id} className={score.status}>
                <button
                  type="button"
                  aria-pressed={active === score.id}
                  onClick={() => setFocus(active === score.id ? null : score.id)}
                >
                  <span>{rule?.name}</span>
                  <Level level={score.level} />
                </button>
                {(score.status !== 'pass' || active === score.id) && (
                  <div className="why">
                    <p>{score.finding}</p>
                    <p className="anchor">
                      Level {score.level}: {rule?.levels[String(score.level)]}
                    </p>
                    {score.evidence
                      .filter((item) => !item.verified)
                      .map((item) => (
                        <p key={item.quote} className="fake">
                          Not in the chat: “{item.quote}”
                        </p>
                      ))}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        <p className="hint">Select a criterion to see its finding and quotes.</p>
      </aside>
    </div>
  )
}
