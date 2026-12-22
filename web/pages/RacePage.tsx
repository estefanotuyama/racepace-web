import { endOfLapMs, lapAt } from '@racepace/core/analysis'
import type { RaceSession, Replay, Season, Weekend } from '@racepace/core/session'
import type { Command, View } from '@racepace/core/view'
import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EngineerPanel, type Opening, openingOf } from '../engineer'
import { TrackMap } from '../map'
import { SessionTabs, WeekendPicker } from '../picker'
import { type Clock, createClock, useClock } from '../playback'
import { Standings } from '../standings'
import { Timeline } from '../timeline'
import { Catch, coloursOf, FLAGS, LinkIcon, namesOf } from '../ui'
import { createViewStore, type RaceView, raceAddress, raceViewIn, useView, useYours } from '../view'

type Props = {
  season: Season
  weekend: Weekend
  session: RaceSession
  replay: Promise<Replay> | null
}

const PARTS = { race: 'Race', standings: 'Standings', engineer: 'Engineer' } as const

export function RacePage({ season, weekend, session, replay }: Props) {
  const nameOf = useMemo(() => namesOf(season, session), [season, session])
  const colourOf = useMemo(() => coloursOf(season, session), [season, session])
  const opening = useMemo(() => openingOf(session, nameOf), [session, nameOf])
  const start = useMemo(() => startOf(session, opening), [session, opening])
  const [store] = useState(() =>
    createViewStore(raceViewIn(window.location.search, start, session)),
  )
  const [clock] = useState(() => clockFor(session, store.get()))
  const [part, setPart] = useState<keyof typeof PARTS>('race')
  const view = useView(store)
  const yours = useYours(store)

  const lap = useClock(clock, (c) => lapAt(session, c.now()))

  // The address always describes what is on screen, so reload, back and share just work. It waits
  // for the screen to rest, because browsers limit how often it may change.
  useEffect(() => {
    const address = raceAddress({ ...view, atLap: lap }, start)
    const timer = setTimeout(() => window.history.replaceState(null, '', address), 300)
    return () => clearTimeout(timer)
  }, [view, lap, start])

  // The engineer moves the screen only until the visitor touches it.
  const mayMove = useRef(false)
  const send = useCallback(
    (command: Command) => {
      mayMove.current = false
      store.send(command)
      if (command.do === 'go-to-lap') goTo(clock, session, command.lap)
    },
    [store, clock, session],
  )
  const show = useCallback(
    (next: View) => {
      if (next.page !== 'race') return
      // Your own view is kept with the lap the replay had reached.
      if (!store.yours()) store.send({ do: 'go-to-lap', lap: lapAt(session, clock.now()) })
      store.showEngineers(next)
      if (next.atLap) goTo(clock, session, next.atLap)
    },
    [store, clock, session],
  )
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
            <Catch
              instead={() => (
                <p className="stage-note" role="alert">
                  The cars didn’t load. Everything else works.
                </p>
              )}
            >
              <Suspense
                fallback={<p className="stage-note">Loading {session.entries.length} cars</p>}
              >
                <Cars {...{ session, replay, clock, colourOf, nameOf }} pair={view.pair} />
              </Suspense>
            </Catch>
          ) : (
            <p className="stage-note">
              Nobody recorded where the cars were in this race. Everything else works.
            </p>
          )}
        </section>
        <EngineerPanel
          {...{ opening, nameOf }}
          readView={() => ({ ...store.get(), atLap: lapAt(session, clock.now()) })}
          onAsk={() => {
            mayMove.current = true
          }}
          onView={(next) => {
            if (mayMove.current) show(next)
          }}
          onShow={(next) => {
            show(next)
            setPart('race')
          }}
        />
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
function startOf(session: RaceSession, opening: Opening): RaceView {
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
    atLap: opening.lap,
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
