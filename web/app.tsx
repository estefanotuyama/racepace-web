import type { Season } from '@racepace/core/session'
import { Suspense, use, useState, ViewTransition } from 'react'
import { loadReplay, loadSeason, loadSession, NotHere } from './files'
import {
  FrameContext,
  Header,
  MissingPage,
  Opening,
  PracticePage,
  QualifyingPage,
  RacePage,
  SeasonPage,
  useNewFrame,
} from './pages'
import { Catch, sessionName, weekendName } from './ui'
import { LATEST_YEAR, type Place, usePlace, YEARS } from './view'
import { SharedNote } from './welcome'

export function App() {
  return (
    <Catch instead={(error) => <Failure error={error} />}>
      <Suspense fallback={<Opening />}>
        <Page />
      </Suspense>
    </Catch>
  )
}

/** The header stays, and what is under it changes with the address. */
function Page() {
  const { visit, heading, isMoving, follow, goTo } = usePlace()
  const frame = useNewFrame()
  const season = use(loadSeason(`${visit.place.year}`))
  // The weekend somebody goes to is named at once, unless it is one of another season.
  const shown = heading.year === season.year ? heading : visit.place
  // Somebody who came through a link is offered the tour once, wherever they go next.
  const [cameToSession] = useState(visit.place.weekend !== null)
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it only hears the links inside it
    // biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard presses a link as a click
    <div
      className="page"
      data-part={frame.part}
      data-engineer={frame.isEngineerOpen ? 'open' : 'closed'}
      data-moving={isMoving}
      onClick={follow}
    >
      <Header
        season={season}
        weekend={season.weekends.find((one) => one.id === shown.weekend)}
        session={shown.session ?? 'race'}
        year={heading.year}
        goTo={goTo}
      />
      <FrameContext value={frame}>
        <ViewTransition key={visit.id}>
          <Catch instead={(error) => <Failure error={error} />}>
            <Body season={season} place={visit.place} />
          </Catch>
        </ViewTransition>
      </FrameContext>
      {cameToSession && visit.place.weekend && <SharedNote year={season.year} />}
    </div>
  )
}

function Body({ season, place }: { season: Season; place: Place }) {
  if (!place.weekend) {
    return (
      <>
        <title>{`${season.year} season, RacePace`}</title>
        <SeasonPage season={season} />
      </>
    )
  }
  const weekend = season.weekends.find((one) => one.id === place.weekend)
  const here = weekend?.sessions.find((one) => one.id === (place.session ?? 'race'))
  if (!weekend || !here) throw new NotHere(window.location.pathname)
  if (!here.files) {
    return (
      <>
        <title>{`${weekendName(weekend)} ${sessionName(here.id)} ${season.year}, RacePace`}</title>
        <MissingPage {...{ season, weekend }} session={here.id} />
      </>
    )
  }
  return (
    <>
      <title>{`${weekendName(weekend)} ${sessionName(here.id)} ${season.year}, RacePace`}</title>
      <SessionPage season={season} files={here.files} />
    </>
  )
}

type SessionProps = {
  season: Season
  files: { session: string; replay: string | null }
}

function SessionPage({ season, files }: SessionProps) {
  const session = use(loadSession(files.session))
  // Practice has no map, so its biggest file is not fetched.
  const replay = files.replay && session.kind !== 'practice' ? loadReplay(files.replay) : null
  switch (session.kind) {
    case 'race':
    case 'sprint':
      return <RacePage {...{ season, session, replay }} />
    case 'qualifying':
    case 'sprint-qualifying':
      return <QualifyingPage {...{ season, session, replay }} />
    case 'practice':
      return <PracticePage {...{ season, session }} />
  }
}

/** Says what went wrong and what to do about it, instead of an empty page. */
function Failure({ error }: { error: Error }) {
  const isMissing = error instanceof NotHere
  return (
    <div className="whole-page" role="alert">
      <h1>{isMissing ? 'There is nothing at this address' : 'This page didn’t load'}</h1>
      <p>
        {isMissing
          ? `RacePace has the seasons of ${YEARS.at(-1)} to ${LATEST_YEAR}.`
          : 'Check your connection and try again.'}
      </p>
      <div className="whole-page-ways">
        {!isMissing && (
          <button
            type="button"
            className="button button-strong"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        )}
        <a className="button" href={`/${LATEST_YEAR}`}>
          See the {LATEST_YEAR} season
        </a>
      </div>
    </div>
  )
}
