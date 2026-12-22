import { endOfLapMs, lapAt } from '@racepace/core/analysis'
import type { RaceSession, Replay, Season, Weekend } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import { Suspense, use, useCallback, useEffect, useMemo, useState } from 'react'
import { EngineerPanel, openingOf } from '../engineer'
import { TrackMap } from '../map'
import { SessionTabs, WeekendPicker } from '../picker'
import { type Clock, createClock, useClock } from '../playback'
import { Standings } from '../standings'
import { Timeline } from '../timeline'
import { coloursOf, FLAGS, LinkIcon, namesOf } from '../ui'
import { createViewStore, type RaceView, raceAddress, raceViewIn, useView, useYours } from '../view'

type Props = {
  season: Season
  weekend: Weekend
  session: RaceSession
  replay: Promise<Replay> | null
}

const PARTS = { race: 'Race', standings: 'Standings', engineer: 'Engineer' } as const

export function RacePage({ season, weekend, session, replay }: Props) {
  const nameOf = useMemo(() => namesOf(session), [session])
  const colourOf = useMemo(() => coloursOf(season, session), [season, session])
  const start = useMemo(() => startOf(session, nameOf), [session, nameOf])
  const [store] = useState(() =>
    createViewStore(raceViewIn(window.location.search, start, session)),
  )
  const [clock] = useState(() => clockFor(session, store.get()))
  const [part, setPart] = useState<keyof typeof PARTS>('race')
  const view = useView(store)
  const yours = useYours(store)

  // The address always describes what is on screen, so reload, back and share just work.
  useEffect(() => {
    window.history.replaceState(null, '', raceAddress(view, start))
  }, [view, start])

  const send = useCallback(
    (command: Command) => {
      store.send(command)
      if (command.do === 'go-to-lap') goTo(clock, session, command.lap)
    },
    [store, clock, session],
  )
  const lap = useClock(clock, (c) => lapAt(session, c.now()))
  const goBack = yours
    ? () => {
        send({ do: 'restore', view: yours })
        if (yours.atLap) goTo(clock, session, yours.atLap)
      }
    : null

  return (
    <div className="page" data-part={part}>
      <header>
        <a className="brand" href={`/${season.year}`}>
          RacePace
        </a>
        <a className="season-link" href={`/${season.year}`}>
          {season.year} <span>season</span>
        </a>
        <WeekendPicker {...{ season, weekend }} />
        <SessionTabs {...{ season, weekend }} session={session.session} />
        <span className="header-right">
          <span className="lap-of">
            Lap {lap} of {session.lapsPlanned}
          </span>
          <Flag {...{ session, clock }} />
          <CopyLink />
        </span>
      </header>
      <main>
        <Standings {...{ season, session, view, lap, colourOf, nameOf, send }} />
        <section className="stage" aria-label="Track">
          {replay ? (
            <Suspense
              fallback={<p className="stage-note">Loading {session.entries.length} cars</p>}
            >
              <Cars {...{ session, replay, clock, colourOf, nameOf }} pair={view.pair} />
            </Suspense>
          ) : (
            <p className="stage-note">
              Nobody recorded where the cars were in this race. Everything else works.
            </p>
          )}
        </section>
        <EngineerPanel {...{ session, nameOf }} />
      </main>
      <Timeline {...{ session, view, clock, colourOf, nameOf, send, goBack }} />
      <nav className="parts" aria-label="Views">
        {(Object.keys(PARTS) as (keyof typeof PARTS)[]).map((one) => (
          <button key={one} type="button" aria-pressed={part === one} onClick={() => setPart(one)}>
            {PARTS[one]}
          </button>
        ))}
      </nav>
    </div>
  )
}

/** Waits for the big file, so the rest of the page does not have to. */
function Cars({
  replay,
  ...rest
}: Omit<Parameters<typeof TrackMap>[0], 'replay'> & { replay: Promise<Replay> }) {
  return <TrackMap {...rest} replay={use(replay)} />
}

function Flag({ session, clock }: { session: RaceSession; clock: Clock }) {
  const state = useClock(clock, (c) => {
    const now = c.now()
    return session.intervals.findLast((interval) => interval.startMs <= now)?.state ?? 'green'
  })
  const { name, colour } = FLAGS[state]
  return (
    <span className="flag" style={{ background: colour }} data-flag={state}>
      {name}
    </span>
  )
}

function CopyLink() {
  const [isCopied, setIsCopied] = useState(false)
  useEffect(() => {
    if (!isCopied) return
    const timer = setTimeout(() => setIsCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [isCopied])
  return (
    <button
      type="button"
      className="button button-link"
      onClick={async () => {
        await navigator.clipboard.writeText(window.location.href)
        setIsCopied(true)
      }}
    >
      <LinkIcon />
      <span aria-live="polite">{isCopied ? 'Copied' : 'Copy link'}</span>
    </button>
  )
}

/** The first two drivers, paused at the moment that decided the race. */
function startOf(session: RaceSession, nameOf: (driver: string) => string): RaceView {
  const [first, second] = session.result
  if (!first || !second) throw new Error('A race needs two drivers')
  return {
    page: 'race',
    year: session.year,
    weekend: session.weekend,
    session: session.session,
    pair: [first.driver, second.driver],
    others: [],
    laps: null,
    rules: [],
    chart: 'gap',
    tab: 'result',
    atLap: openingOf(session, nameOf)?.lap ?? session.lapsPlanned,
  }
}

function clockFor(session: RaceSession, view: RaceView): Clock {
  const ends = session.laps.flatMap((lap) => lap.endMs ?? [])
  const endMs = Math.max(session.lightsOutMs, ...ends)
  const atMs = endOfLapMs(session, view.atLap ?? session.lapsPlanned) ?? endMs
  return createClock(session.lightsOutMs, endMs, justBefore(atMs))
}

function goTo(clock: Clock, session: RaceSession, lap: number) {
  const endMs = endOfLapMs(session, lap)
  if (endMs !== null) clock.seek(justBefore(endMs))
}

/** The end of a lap is already the start of the next one. */
const justBefore = (ms: number) => ms - 1
