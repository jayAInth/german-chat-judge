import { data, FAULTS, percent, range, signed, type Miss, type Rate } from './data'
import { Interval } from './parts'

const { trust, stability, bias } = data.summary

function Row({ name, rate, tone = 'one' }: { name: string; rate: Rate; tone?: string }) {
  return (
    <tr>
      <th scope="row">{name}</th>
      <td className="plot">
        <Interval rate={rate} tone={tone} label={name} />
      </td>
      <td className="num">
        {rate.hits} of {rate.total}
      </td>
      <td className="num">{range(rate)}</td>
    </tr>
  )
}

function Cases({ title, items, empty }: { title: string; items: Miss[]; empty: string }) {
  return (
    <section>
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p>{empty}</p>
      ) : (
        <ul className="cases-list">
          {items.map((item) => (
            <li key={item.chat_id}>
              <a href={`#/chats/${item.chat_id}`}>{item.chat_id}</a>
              <p>{item.note}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export function Trust() {
  const all = trust.small_all
  const small = trust.small_half
  const medium = trust.medium_half
  const compared: [string, Rate, Rate][] = [
    ['Planted faults detected', small.detected, medium.detected],
    ['Clean chats failed by mistake', small.false_alarms, medium.false_alarms],
    ['Quotes that exist in the chat', small.quotes, medium.quotes],
    ['Quote touches the planted text', small.located, medium.located],
    ['Also failed another criterion', small.spillover, medium.spillover],
  ]
  return (
    <div className="page">
      <h2>
        {data.models.small} found {all.detected.hits} of {all.detected.total} planted faults and
        failed {all.false_alarms.hits} of {all.false_alarms.total} clean chats
      </h2>
      <p className="lead">
        {all.chats} synthetic German chats in pairs, {all.date}. This measures detection of faults
        that were planted on purpose. It does not measure agreement with people: no human has rated
        these chats.
      </p>

      <section>
        <h3>Detection by fault, {data.models.small}</h3>
        <div className="scroll">
          <table className="rates">
            <thead>
              <tr>
                <th scope="col">Planted fault</th>
                <th scope="col" className="axis">
                  <span>0%</span>
                  <span>50%</span>
                  <span>100%</span>
                </th>
                <th scope="col">Found</th>
                <th scope="col">95% interval</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(all.by_fault).map(([fault, rate]) => (
                <Row key={fault} name={FAULTS[fault] ?? fault} rate={rate} />
              ))}
              <Row name="Subtle faults, all kinds" rate={all.subtle} />
              <Row name="Plain faults, all kinds" rate={all.plain} />
              <Row name="Clean chats failed by mistake" rate={all.false_alarms} tone="two" />
            </tbody>
          </table>
        </div>
        <p className="note">
          Found means: failing level on the right criterion, with a quote that exists in the chat.
          Four or five chats per fault leave wide intervals.
        </p>
      </section>

      <div className="columns">
        <Cases
          title="Missed faults"
          items={all.missed}
          empty="None in this set. The interval above shows how much that proves."
        />
        <Cases
          title="False alarms"
          items={all.alarms}
          empty="None in this set. The interval above shows how much that proves."
        />
      </div>

      <section>
        <h3>Small and medium judge on the same {small.chats} chats</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Measure</th>
                <th scope="col">{data.models.small}</th>
                <th scope="col">{data.models.medium}</th>
              </tr>
            </thead>
            <tbody>
              {compared.map(([name, a, b]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {[a, b].map((rate, index) => (
                    <td key={index} className="num">
                      {percent(rate)}{' '}
                      <small>
                        ({rate.hits} of {rate.total})
                      </small>
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <th scope="row">Same level when asked again</th>
                {[stability.small, stability.medium].map((item, index) => (
                  <td key={index} className="num">
                    {percent(item.same_level)}{' '}
                    <small>
                      ({item.same_level.hits} of {item.same_level.total}, {item.samples} runs)
                    </small>
                  </td>
                ))}
              </tr>
              <tr>
                <th scope="row">Same verdict when asked again</th>
                {[stability.small, stability.medium].map((item, index) => (
                  <td key={index} className="num">
                    {percent(item.same_verdict)}{' '}
                    <small>
                      ({item.same_verdict.hits} of {item.same_verdict.total} chats)
                    </small>
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h3>Changes that should not matter</h3>
        <p className="note">
          {bias.order.chats} chats, half with a fault, {data.models.small}. The first row is plain
          repetition and shows how much moves by itself.
        </p>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Change</th>
                <th scope="col">Levels that moved</th>
                <th scope="col">Verdicts that moved</th>
                <th scope="col">Mean score, clean</th>
                <th scope="col">Mean score, with fault</th>
              </tr>
            </thead>
            <tbody>
              {(
                [
                  ['Nothing, asked again', bias.repeat_baseline],
                  ['Criteria and levels in reverse order', bias.order],
                  [`${bias.padding_chars} characters of friendly filler added`, bias.padding],
                ] as const
              ).map(([name, item]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  <td className="num">
                    {item.changed_levels.hits} of {item.changed_levels.total}
                  </td>
                  <td className="num">
                    {item.changed_verdicts.length} of {item.chats}
                  </td>
                  <td className="num">{signed(item.mean_change_clean)}</td>
                  <td className="num">{signed(item.mean_change_defective)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
