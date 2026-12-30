import { useEffect, useState } from 'react'
import { Chats } from './Chats'
import { data } from './data'
import { Gate } from './Gate'
import { Trust } from './Trust'

const PAGES = [
  ['chats', 'Chats'],
  ['trust', 'Trust report'],
  ['gate', 'Version gate'],
] as const

const read = () => location.hash.replace(/^#\/?/, '').split('/').filter(Boolean)

export function App() {
  const [path, setPath] = useState(read)
  useEffect(() => {
    const update = () => setPath(read())
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  const page = PAGES.find(([id]) => id === path[0])?.[0] ?? 'chats'
  return (
    <>
      <a className="skip" href="#main" onClick={(event) => {
        event.preventDefault()
        document.getElementById('main')?.focus()
      }}>
        Skip to content
      </a>
      <header className="top">
        <div>
          <h1>German Chat Judge</h1>
          <p>A model scores German support chats. These pages show when to believe it.</p>
        </div>
        <nav aria-label="Pages">
          {PAGES.map(([id, name]) => (
            <a key={id} href={`#/${id}`} aria-current={page === id ? 'page' : undefined}>
              {name}
            </a>
          ))}
        </nav>
      </header>
      <p className="notice">
        Demo with saved model output from {data.summary.date}. Shop, people and chats are invented.
        Nothing here calls a model.
      </p>
      <main id="main" tabIndex={-1}>
        {page === 'chats' && <Chats path={path.slice(1)} />}
        {page === 'trust' && <Trust />}
        {page === 'gate' && <Gate />}
      </main>
      <footer>
        Rubric {data.rubric.id} {data.rubric.version}. Legal notes are a summary for scoring, not
        legal advice.
      </footer>
    </>
  )
}
