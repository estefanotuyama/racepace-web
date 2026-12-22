import { compareLaps, getFacts, lapThatSet, speedAround } from '@racepace/core/analysis'
import type { QualifyingSession, Replay, Season, Weekend } from '@racepace/core/session'
import type { DriverLap } from '@racepace/core/view'
import { type ReactNode, Suspense, use, useCallback, useMemo, useState } from 'react'
import { EngineerPanel, qualifyingOpening } from '../engineer'
import { LapMap } from '../map'
import { SessionTabs, WeekendPicker } from '../picker'
import { createClock } from '../playback'
import { QualifyingList } from '../standings'
import { PlayButtons, SpeedChart, type Trace } from '../timeline'
import { Chevron, coloursOf, lapTimeText, namesOf } from '../ui'
import { type QualifyingView, qualifyingAddress, qualifyingViewIn } from '../view'
import { BackToMine, Brand, CopyLink, Shell } from './Shell'
import { useScreen } from './useScreen'

type Props = {
  season: Season
  weekend: Weekend
  session: QualifyingSession
  replay: Promise<Replay> | null
}

/** Places around the lap at which the two speeds are compared. */
const PLACES = 300
const SPEEDS = [1, 0.5]

export function QualifyingPage({ season, weekend, session, replay }: Props) {
  const nameOf = useMemo(() => namesOf(season, session), [season, session])
  const colourOf = useMemo(() => coloursOf(season, session), [season, session])
  const opening = useMemo(() => qualifyingOpening(session, nameOf), [session, nameOf])
  const start = useMemo(() => comparisonOf(session), [session])
  const { view, part, setPart, send, goBack, engineer } = useScreen<QualifyingView>({
    first: () => qualifyingViewIn(window.location.search, start, session),
    addressOf: useCallback((next: QualifyingView) => qualifyingAddress(next, start), [start]),
  })
  const compare = (first: QualifyingView['first'], second: QualifyingView['second']) => {
    const [a, b] = [timed(first), timed(second)]
    if (a && b) send({ do: 'compare-laps', first: a, second: b })
  }
  const pole = session.result[0]?.segmentsMs.findLast((ms) => ms !== null)
  const [first, second] = [timed(view.first), timed(view.second)]
  const back = goBack && <BackToMine goBack={goBack} />
  const choices = (
    <>
      <LapChoice
        {...{ session, nameOf, colourOf }}
        label="First lap"
        lap={view.first}
        other={view.second}
        onChoose={(lap) => compare(lap, view.second)}
      />
      <LapChoice
        {...{ session, nameOf, colourOf }}
        label="Second lap"
        lap={view.second}
        other={view.first}
        onChoose={(lap) => compare(view.first, lap)}
      />
      <span className="controls-status">
        {back || <span className="quiet">Speed around the lap, km/h</span>}
      </span>
    </>
  )
  const missing = !replay
    ? 'Nobody recorded where the cars were in this session.'
    : 'One of these two has no lap to compare. Choose another in the list.'
  const isReady = replay && first && second
  return (
    <Shell
      {...{ part, setPart }}
      names={{ picture: 'Laps', list: 'Result', engineer: 'Engineer' }}
      header={
        <>
          <Brand year={season.year} />
          <WeekendPicker {...{ season, weekend }} />
          <SessionTabs {...{ season, weekend }} session={session.session} />
          <span className="header-right">
            {pole && <span className="lap-of">Pole lap {lapTimeText(pole)}</span>}
            <CopyLink />
          </span>
        </>
      }
      timeline={null}
    >
      <QualifyingList
        {...{ session, colourOf, nameOf }}
        compared={[view.first.driver, view.second.driver]}
        onChoose={(driver) => {
          if (driver === view.first.driver) return
          const next = comparisonOf(session, view.first.driver, driver)
          compare(next.first, next.second)
        }}
      />
      {isReady ? (
        <Suspense fallback={<p className="stage stage-note">Loading both laps</p>}>
          <Laps
            // A new pair starts its own clock.
            key={`${first.driver}${first.lap}${second.driver}${second.lap}`}
            {...{ session, replay, first, second, nameOf, colourOf }}
          >
            {choices}
          </Laps>
        </Suspense>
      ) : (
        <>
          <p className="stage stage-note">{missing}</p>
          <section className="timeline laps-timeline" aria-label="Laps">
            <div className="controls">{choices}</div>
          </section>
        </>
      )}
      <EngineerPanel {...{ opening, nameOf }} {...engineer} hint="Ask about qualifying" />
    </Shell>
  )
}

/** Both laps on the map and their speeds under it. They share one clock. */
function Laps(props: {
  session: QualifyingSession
  replay: Promise<Replay>
  first: DriverLap
  second: DriverLap
  nameOf: (driver: string) => string
  colourOf: (driver: string) => string
  children: ReactNode
}) {
  const { session, first, second, nameOf, colourOf, children } = props
  const replay = use(props.replay)
  const comparison = useMemo(
    () => compareLaps(session, replay, first, second),
    [session, replay, first, second],
  )
  const [one, two] = useMemo(() => {
    const traceOf = (lap: DriverLap, colour: string): Trace | null => {
      const row = session.laps.find((r) => r.driver === lap.driver && r.lap === lap.lap)
      if (!row || row.startMs === null) return null
      const segment = row.segment ? `, Q${row.segment}` : ''
      return {
        name: `${nameOf(lap.driver)}${first.driver === second.driver ? segment : ''}`,
        driver: lap.driver,
        lap: { ...row, startMs: row.startMs },
        colour,
        speeds: speedAround(replay, row, PLACES),
      }
    }
    const [a, b] = [colourOf(first.driver), colourOf(second.driver)]
    // Teammates share a colour, so the second lap is drawn in ink instead.
    return [traceOf(first, a), traceOf(second, a === b ? 'var(--quiet-ink)' : b)] as const
  }, [session, replay, first, second, nameOf, colourOf])
  const longest = Math.max(one?.lap.timeMs ?? 0, two?.lap.timeMs ?? 0)
  const [clock] = useState(() => createClock(0, longest, longest / 2, 1))
  if (!one || !two) return <p className="stage stage-note">Nobody knows when this lap started.</p>
  const ghost = (trace: Trace, lap: DriverLap) => ({
    lap,
    startMs: trace.lap.startMs,
    colour: trace.colour,
    speeds: trace.speeds,
  })
  return (
    <>
      <section className="stage" aria-label="Track">
        <LapMap {...{ replay, clock }} first={ghost(one, first)} second={ghost(two, second)} />
        <p className="stage-caption quiet">
          Coloured where one car was over 5 km/h faster. The dot is {one.name}, the ring is{' '}
          {two.name}. Both laps start at the same moment.
        </p>
      </section>
      <div className="laps-timeline">
        <SpeedChart {...{ replay, clock, comparison }} first={one} second={two}>
          <PlayButtons clock={clock} speeds={SPEEDS} />
          {children}
        </SpeedChart>
      </div>
    </>
  )
}

function LapChoice(props: {
  session: QualifyingSession
  label: string
  lap: QualifyingView['first']
  other: QualifyingView['first']
  nameOf: (driver: string) => string
  colourOf: (driver: string) => string
  onChoose: (lap: DriverLap) => void
}) {
  const { session, label, lap, other, nameOf, colourOf, onChoose } = props
  const options = session.result.flatMap(({ driver }) =>
    ([3, 2, 1] as const).flatMap((segment) => {
      const number = lapThatSet(session, driver, segment)
      return number === null || (driver === other.driver && number === other.lap)
        ? []
        : [{ driver, lap: number, segment }]
    }),
  )
  const row = session.laps.find((one) => one.driver === lap.driver && one.lap === lap.lap)
  return (
    <label className="button choice">
      <span className="swatch" style={{ background: colourOf(lap.driver) }} />
      <span className="choice-name">{nameOf(lap.driver)}</span>
      <span className="choice-code">{lap.driver}</span>
      {row?.segment ? ` Q${row.segment}` : ''}
      <Chevron />
      <select
        aria-label={label}
        value={`${lap.driver} ${lap.lap}`}
        onChange={(event) => {
          const chosen = options.find((o) => `${o.driver} ${o.lap}` === event.target.value)
          if (chosen) onChoose({ driver: chosen.driver, lap: chosen.lap })
        }}
      >
        {options.map((option) => (
          <option key={`${option.driver}${option.lap}`} value={`${option.driver} ${option.lap}`}>
            {nameOf(option.driver)}, Q{option.segment}
          </option>
        ))}
      </select>
    </label>
  )
}

const timed = ({ driver, lap }: QualifyingView['first']): DriverLap | null =>
  lap === null ? null : { driver, lap }

/** The laps that decided between two drivers, by default the first two. */
function comparisonOf(session: QualifyingSession, a?: string, b?: string): QualifyingView {
  const [first, second] = [a, b].map((driver, i) => driver ?? session.result[i]?.driver)
  if (!first || !second) throw new Error('Qualifying needs two drivers')
  const { view } = getFacts(session, [first, second])
  if (view.page !== 'qualifying') throw new Error('Qualifying facts show qualifying')
  return view
}
