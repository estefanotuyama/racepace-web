import { endOfLapMs, lapAt } from '@racepace/core/analysis'
import type { RaceSession, Replay, Season, Weekend } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import { Suspense, use, useCallback, useMemo, useState } from 'react'
import { EngineerPanel, openingOf } from '../engineer'
import { TrackMap } from '../map'
import { SessionTabs, WeekendPicker } from '../picker'
import { type Clock, createClock, useClock } from '../playback'
import { Standings } from '../standings'
import { Timeline } from '../timeline'
import { Catch, coloursOf, FLAGS, namesOf } from '../ui'
import { type RaceView, raceAddress, raceViewIn } from '../view'
import { BackToMine, Brand, CopyLink, Shell } from './Shell'
import { useScreen } from './useScreen'

type Props = {
  season: Season
  weekend: Weekend
  session: RaceSession
  replay: Promise<Replay> | null
}

export function RacePage({ season, weekend, session, replay }: Props) {
  const nameOf = useMemo(() => namesOf(season, session), [season, session])
  const colourOf = useMemo(() => coloursOf(season, session), [season, session])
  const opening = useMemo(() => openingOf(session, nameOf), [session, nameOf])
  const start = useMemo(() => startOf(session, opening), [session, opening])
  const [clock] = useState(() =>
    clockFor(session, raceViewIn(window.location.search, start, session)),
  )
  const goTo = useCallback(
    (lap: number | null) => {
      const endMs = lap === null ? null : endOfLapMs(session, lap)
      if (endMs !== null) clock.seek(justBefore(endMs))
    },
    [session, clock],
  )
  const lap = useClock(clock, (c) => lapAt(session, c.now()))
  const { view, part, setPart, send, goBack, engineer } = useScreen<RaceView>({
    moving: { atLap: lap },
    first: () => raceViewIn(window.location.search, start, session),
    addressOf: useCallback((next: RaceView) => raceAddress(next, start), [start]),
    onCommand: useCallback(
      (command: Command) => {
        if (command.do === 'go-to-lap') goTo(command.lap)
      },
      [goTo],
    ),
    onShown: (next) => goTo(next.atLap),
  })

  return (
    <Shell
      {...{ part, setPart }}
      names={{ picture: 'Race', list: 'Standings', engineer: 'Engineer' }}
      header={
        <>
          <Brand year={season.year} />
          <WeekendPicker {...{ season, weekend }} />
          <SessionTabs {...{ season, weekend }} session={session.session} />
          <span className="header-right">
            <span className="lap-of">
              Lap {lap} of {session.lapsPlanned}
            </span>
            <Flag {...{ session, clock }} />
            <CopyLink />
          </span>
        </>
      }
      timeline={
        <Timeline {...{ session, view, clock, colourOf, nameOf, send }}>
          {goBack && <BackToMine goBack={goBack} />}
        </Timeline>
      }
    >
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
            There is no usable recording of where the cars were. Everything else works.
          </p>
        )}
      </section>
      <EngineerPanel {...{ opening, nameOf }} {...engineer} hint="Ask about this race" />
    </Shell>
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

/** The first two drivers, paused at the moment that decided the race. */
function startOf(session: RaceSession, { lap }: { lap: number }): RaceView {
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
    atLap: lap,
  }
}

function clockFor(session: RaceSession, view: RaceView): Clock {
  const ends = session.laps.flatMap((lap) => lap.endMs ?? [])
  const endMs = Math.max(session.lightsOutMs, ...ends)
  const atMs = endOfLapMs(session, view.atLap ?? session.lapsPlanned) ?? endMs
  return createClock(session.lightsOutMs, endMs, justBefore(atMs), 10)
}

/** The end of a lap is already the start of the next one. */
const justBefore = (ms: number) => ms - 1
