import { useState } from 'react'
import { criterion, data, signed, type Version } from './data'
import { Transcript, Verdict } from './parts'

const { gate } = data.summary

const newlyFails = (version: Version) =>
  version.v2.result.verdict === 'fail' && version.v1.result.verdict !== 'fail'

// One decimal where it is needed, so that 99.5% is never shown as 100%.
const share = (value: number) => `${Number((100 * value).toFixed(1))}%`

export function Gate() {
  const [id, setId] = useState(() => (data.versions.find(newlyFails) ?? data.versions[0]!).id)
  const item = data.versions.find((version) => version.id === id)!
  const result = gate.v1_v2
  const name = (score: string) => (score === 'overall' ? 'Overall' : criterion(score)?.name)
  const failing = (version: 'v1' | 'v2') =>
    data.versions.filter((entry) => entry[version].result.verdict === 'fail').length
  const safe = gate.sensitivity.filter((row) => row.fail === 1)[0]
  const again = gate.same_version_twice
  return (
    <div className="page">
      <h2>
        {result.outcome === 'fail'
          ? `The gate stops version 2: its overall score is ${Math.abs(result.scores[0]!.change).toFixed(2)} levels lower`
          : `Gate result: ${result.outcome}`}
      </h2>
      <p className="lead">
        Two versions of a chatbot answered the same {result.chats} customer messages. Version 1 had
        the shop facts and legal notes in its prompt. Version 2 was told to be short, friendly and
        promotional, and lost them. Replies and scores are saved output of {data.models.small},{' '}
        {data.summary.date}. {failing('v1')} replies of version 1 and {failing('v2')} of version 2
        failed.
      </p>

      <section>
        <h3>Scores, levels 1 to 4</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Score</th>
                <th scope="col">Version 1</th>
                <th scope="col">Version 2</th>
                <th scope="col">Change (95% interval)</th>
                <th scope="col">Adjusted p</th>
                <th scope="col">Gate</th>
              </tr>
            </thead>
            <tbody>
              {result.scores.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{name(row.id)}</th>
                  <td className="num">{row.baseline.toFixed(2)}</td>
                  <td className="num">{row.candidate.toFixed(2)}</td>
                  <td className="num">
                    {signed(row.change)}{' '}
                    <small>
                      ({signed(row.low)} to {signed(row.high)})
                    </small>
                  </td>
                  <td className="num">{row.p < 0.001 ? '< 0.001' : row.p.toFixed(3)}</td>
                  <td>{row.dropped ? <span className="verdict fail">✕ dropped</span> : 'ok'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="side-head">
          <h3>Side by side</h3>
          <label>
            Message{' '}
            <select value={id} onChange={(event) => setId(event.target.value)}>
              {data.versions.map((version) => (
                <option key={version.id} value={version.id}>
                  {version.id}
                  {newlyFails(version) ? ' - newly fails' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="columns versions">
          {(['v1', 'v2'] as const).map((version) => {
            const scores = item[version].result.scores.filter((score) => score.status !== 'pass')
            return (
              <article key={version}>
                <header>
                  <h4>{version === 'v1' ? 'Version 1' : 'Version 2'}</h4>
                  <Verdict result={item[version].result} />
                </header>
                <Transcript turns={item[version].turns} scores={scores} planted={null} />
                {scores.map((score) => (
                  <p key={score.id} className="finding">
                    <strong>
                      {name(score.id)}, level {score.level}.
                    </strong>{' '}
                    {score.finding}
                  </p>
                ))}
              </article>
            )
          })}
        </div>
      </section>

      <section>
        <h3>How many broken replies does it take?</h3>
        <p>
          Saved scores of clean chats were swapped for their defective twins, at random, in a set of{' '}
          {gate.sensitivity[0]?.of} chats. A few broken replies never prove a drop. The gate then asks
          for a person if one of them breaks a critical criterion. A single rude or unhelpful reply
          passes, so read the list of failed chats as well.
          {safe && ` From ${safe.broken} broken replies on it failed every time.`}
        </p>
        <div className="scroll">
          <table className="sensitivity">
            <thead>
              <tr>
                <th scope="col">Broken replies</th>
                {gate.sensitivity.map((row) => (
                  <th scope="col" key={row.broken} className="num">
                    {row.broken}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(['fail', 'review'] as const).map((outcome) => (
                <tr key={outcome}>
                  <th scope="row">{outcome === 'fail' ? 'Gate fails' : 'Asks for a person'}</th>
                  {gate.sensitivity.map((row) => (
                    <td key={row.broken} className="num">
                      {share(row[outcome])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          Scoring one unchanged set of {again.chats} chats twice gave the result “{again.outcome}”
          {again.outcome === 'review' &&
            `: ${again.reasons[0]}, although nothing had changed. A review flag is a reason to read, not a finding`}
          . 200 random draws per column. The unchanged chats keep identical scores here, so with real
          repeat noise the gate is somewhat less sensitive.
        </p>
      </section>
    </div>
  )
}
