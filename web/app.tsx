import { Component, type ReactNode, Suspense, use } from 'react'
import { loadReplay, loadSeason, loadSession, NotHere } from './files'
import { PracticePage, QualifyingPage, RacePage, SeasonPage } from './pages'
import { placeIn } from './view'
import { SharedNote } from './welcome'

export function App() {
  return (
    <Failure>
      <Suspense fallback={<p className="whole-page quiet">Loading</p>}>
        <Page />
        {placeIn(window.location.pathname).weekend && (
          <SharedNote year={placeIn(window.location.pathname).year} />
        )}
      </Suspense>
    </Failure>
  )
}

function Page() {
  const { year, weekend: weekendId, session: sessionId } = placeIn(window.location.pathname)
  const season = use(loadSeason(`${year}`))
  if (!weekendId) return <SeasonPage season={season} />
  const weekend = season.weekends.find((one) => one.id === weekendId)
  const here = weekend?.sessions.find((one) => one.id === (sessionId ?? 'race'))
  if (!weekend || !here?.files) throw new NotHere(window.location.pathname)
  const session = use(loadSession(here.files.session))
  // Practice has no map, so its biggest file is not fetched.
  const replay =
    here.files.replay && session.kind !== 'practice' ? loadReplay(here.files.replay) : null
  switch (session.kind) {
    case 'race':
    case 'sprint':
      return <RacePage {...{ season, weekend, session, replay }} />
    case 'qualifying':
    case 'sprint-qualifying':
      return <QualifyingPage {...{ season, weekend, session, replay }} />
    case 'practice':
      return <PracticePage {...{ season, weekend, session }} />
  }
}

/** Says what went wrong and what to do about it, instead of an empty page. */
class Failure extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state = { error: null as Error | null }
  static getDerivedStateFromError = (error: Error) => ({ error })
  override render() {
    const { error } = this.state
    if (!error) return this.props.children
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
}
