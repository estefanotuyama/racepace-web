import { Suspense, use } from 'react'
import { loadReplay, loadSeason, loadSession, NotHere } from './files'
import { RacePage } from './pages'
import { Catch } from './ui'
import { placeIn } from './view'

export function App() {
  return (
    <Catch instead={(error) => <Failure error={error} />}>
      <Suspense fallback={<p className="whole-page quiet">Loading</p>}>
        <Page />
      </Suspense>
    </Catch>
  )
}

function Page() {
  const { year, weekend: weekendId, session: sessionId } = placeIn(window.location.pathname)
  const season = use(loadSeason(`${year}`))
  const weekend = season.weekends.find((one) => one.id === weekendId)
  const here = weekend?.sessions.find((one) => one.id === (sessionId ?? 'race'))
  if (!weekend || !here?.files) throw new NotHere(window.location.pathname)
  const session = use(loadSession(here.files.session))
  const replay = here.files.replay ? loadReplay(here.files.replay) : null
  if (session.kind !== 'race' && session.kind !== 'sprint') {
    throw new NotHere(window.location.pathname)
  }
  return <RacePage {...{ season, weekend, session, replay }} />
}

/** Says what went wrong and what to do about it, instead of an empty page. */
function Failure({ error }: { error: Error }) {
  const isMissing = error instanceof NotHere
  return (
    <div className="whole-page" role="alert">
      <h1>{isMissing ? 'This session is not here' : 'This race didn’t load'}</h1>
      <p>{isMissing ? 'It may be added later.' : 'Check your connection and try again.'}</p>
      <p>
        {!isMissing && (
          <button
            type="button"
            className="button button-strong"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        )}
        <a className="button" href="/2026/abu-dhabi/race">
          Open the Abu Dhabi race
        </a>
      </p>
    </div>
  )
}
