import { criterion, type Rate, type Result, type Score, type Turn } from './data'
import { segments } from './highlight'

export function Verdict({ result }: { result: Result }) {
  const mark = { pass: '✓', fail: '✕', review: '?', error: '!' }[result.verdict] ?? ''
  return (
    <span className={`verdict ${result.verdict}`}>
      <span aria-hidden="true">{mark}</span> {result.verdict}
      {result.overall !== null && <span className="num"> {result.overall.toFixed(2)} of 4</span>}
    </span>
  )
}

export function Transcript({
  turns,
  scores,
  planted,
}: {
  turns: Turn[]
  scores: Score[]
  planted: string | null
}) {
  return (
    <ol className="transcript" lang="de">
      {turns.map((turn, index) => (
        <li key={index} className={turn.role}>
          <span className="who" lang="en">
            {turn.role === 'agent' ? 'Chatbot' : 'Customer'}
          </span>
          <p>
            {segments(turn.text, index, scores, planted).map((part, key) => {
              const text = part.planted ? <span className="planted">{part.text}</span> : part.text
              return part.quoted.length ? (
                <mark
                  key={key}
                  title={`Quoted for: ${part.quoted.map((id) => criterion(id)?.name).join(', ')}`}
                >
                  {text}
                </mark>
              ) : (
                <span key={key}>{text}</span>
              )
            })}
          </p>
        </li>
      ))}
    </ol>
  )
}

export function Level({ level }: { level: number }) {
  return (
    <span className={`level l${level}`} aria-label={`level ${level} of 4`}>
      {[1, 2, 3, 4].map((step) => (
        <i key={step} className={step <= level ? 'on' : ''} />
      ))}
      <b>{level}</b>
    </span>
  )
}

/** A point with its 95% interval on a 0 to 100% axis. */
export function Interval({ rate, tone, label }: { rate: Rate; tone: string; label: string }) {
  const value = rate.total ? (100 * rate.hits) / rate.total : 0
  const text = `${label}: ${rate.hits} of ${rate.total}, 95% interval ${Math.round(100 * rate.low)} to ${Math.round(100 * rate.high)}%`
  return (
    <span className={`interval ${tone}`} role="img" aria-label={text} title={text}>
      <span
        className="span"
        style={{ left: `${100 * rate.low}%`, width: `${100 * (rate.high - rate.low)}%` }}
      />
      <span className="dot" style={{ left: `${value}%` }} />
    </span>
  )
}
