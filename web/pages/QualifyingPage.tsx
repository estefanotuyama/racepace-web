import {
  compareLaps,
  getFacts,
  lapThatSet,
  speedAround,
  WORTH_NAMING_KPH,
} from '@racepace/core/analysis'
import type { QualifyingSession, Replay, Season } from '@racepace/core/session'
import type { DriverLap } from '@racepace/core/view'
import { type ReactNode, Suspense, use, useCallback, useEffect, useMemo, useState } from 'react'
import { EngineerPanel, qualifyingOpening } from '../engineer'
import { LapMap, Readouts } from '../map'
import { createClock, progressOf } from '../playback'
import { QualifyingList } from '../standings'
import { ChooseNote, FasterBy, PlayButtons, Sectors, SpeedChart, type Trace } from '../timeline'
import { Catch, Chevron, coloursOf, Loading, lapTimeText, namesOf } from '../ui'
import { type QualifyingView, qualifyingAddress, qualifyingViewIn } from '../view'
import { chosenDrivers } from './chosen'
import { BackToMine, Shell } from './Shell'
import { useScreen } from './useScreen'

type Props = {
  season: Season
  session: QualifyingSession
  replay: Promise<Replay> | null
}

/** Places around the lap at which the two speeds are compared. */
const PLACES = 600
const SPEEDS = [1, 0.5]

export function QualifyingPage({ season, session, replay }: Props) {
  const nameOf = useMemo(() => namesOf(season, session), [season, session])
  const colourOf = useMemo(() => coloursOf(season, session), [season, session])
  const opening = useMemo(() => qualifyingOpening(session, nameOf), [session, nameOf])
  const start = useMemo(() => comparisonOf(session), [session])
  const { view, send, choosing, goBack, engineer } = useScreen<QualifyingView>({
    first: () => qualifyingViewIn(window.location.search, start, session),
    addressOf: useCallback((next: QualifyingView) => qualifyingAddress(next, start), [start]),
  })
  const compare = (first: QualifyingView['first'], second: QualifyingView['second']) => {
    const [a, b] = [timed(first), timed(second)]
    if (a && b) send({ do: 'compare-laps', first: a, second: b })
  }
  const pole = session.result[0]?.segmentsMs.findLast((ms) => ms !== null)
  const [first, second] = [timed(view.first), timed(view.second)]
  // Somebody without a lap cannot be compared, so their place is free.
  const { chosen, press } = chosenDrivers(
    choosing,
    [first, second].flatMap((lap) => lap?.driver ?? []),
    (a, b) => {
      const next = comparisonOf(session, a, b)
      compare(next.first, next.second)
    },
  )
  const isWaiting = chosen.length < 2
  const back = goBack && <BackToMine goBack={goBack} />
  const colours = [colourOf(view.first.driver), colourOf(view.second.driver)] as const
  // Teammates share a colour, so the second lap gets a neutral one.
  const secondColour = colours[0] === colours[1] ? 'var(--same-team)' : colours[1]
  const choices = isWaiting ? (
    <ChooseNote {...{ chosen, nameOf }} />
  ) : (
    <>
      <LapChoice
        {...{ session, nameOf }}
        colour={colours[0]}
        label="First lap"
        lap={view.first}
        other={view.second}
        onChoose={(lap) => compare(lap, view.second)}
      />
      <LapChoice
        {...{ session, nameOf }}
        colour={secondColour}
        label="Second lap"
        lap={view.second}
        other={view.first}
        onChoose={(lap) => compare(view.first, lap)}
      />
    </>
  )
  const missing = !replay
    ? 'There is no usable recording of where the cars were, so the laps cannot be drawn. The official sector times are below.'
    : 'One of these two has no lap to compare. Choose another in the list.'
  // The official sector times do not need a recording.
  const official = useMemo(() => {
    const [one, two] = [view.first, view.second].map(({ driver, lap }, i) => {
      const row = session.laps.find((r) => r.driver === driver && r.lap === lap)
      const colour = (i === 0 ? colours[0] : secondColour) ?? ''
      return row && { name: nameOf(driver), driver, colour, lap: row }
    })
    if (!one || !two) return null
    const [a, b] = [one, two].map(({ driver, lap }) => ({ driver, lap: lap.lap }))
    return a && b && { comparison: compareLaps(session, null, a, b), first: one, second: two }
  }, [session, view.first, view.second, nameOf, colours[0], secondColour])
  const withoutLaps = (why: string) => (
    <>
      <div className="stage">
        <p className="stage-note">{why}</p>
      </div>
      <section
        className="timeline laps-timeline"
        aria-label="Laps"
        data-waiting={isWaiting || undefined}
      >
        <div className="controls">
          {choices}
          <span className="controls-status">
            {back || (official && !isWaiting && <FasterBy {...official} />)}
          </span>
        </div>
        {official && <Sectors {...official} isSmall={false} left={0} widths={null} />}
      </section>
    </>
  )
  return (
    <Shell
      names={{ picture: 'Laps', list: 'Result', engineer: 'Engineer' }}
      status={pole && <span className="lap-of">Pole lap {lapTimeText(pole)}</span>}
    >
      <QualifyingList {...{ session, chosen, colourOf, nameOf }} onPress={press} />
      {replay && first && second ? (
        <Catch instead={() => withoutLaps('The laps didn’t load. The result still works.')}>
          <Suspense
            fallback={
              <>
                <div className="stage">
                  <Loading what="Loading both laps" />
                </div>
                <div className="timeline timeline-empty" />
              </>
            }
          >
            <Laps
              {...{ session, replay, first, second, nameOf, isWaiting, back }}
              colours={[colours[0], secondColour]}
            >
              {choices}
            </Laps>
          </Suspense>
        </Catch>
      ) : (
        withoutLaps(missing)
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
  colours: readonly [string, string]
  /** One of the two is still to be chosen. */
  isWaiting: boolean
  /** The way back, while the engineer's laps are on screen. */
  back: ReactNode
  children: ReactNode
}) {
  const { session, first, second, nameOf, colours, isWaiting, back, children } = props
  const [firstColour, secondColour] = colours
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
    return [traceOf(first, firstColour), traceOf(second, secondColour)] as const
  }, [session, replay, first, second, nameOf, firstColour, secondColour])
  const cars = useMemo(() => {
    if (!one || !two) return []
    const [mine, other] = [progressOf(replay, one.lap), progressOf(replay, two.lap)]
    return [
      { ...one, atMs: (ms: number) => one.lap.startMs + ms },
      // Two laps are compared at the same place, so the second car is read when it was there.
      { ...two, atMs: (ms: number) => two.lap.startMs + other.msAt(mine.shareAt(ms)) },
    ]
  }, [replay, one, two])
  const longest = Math.max(one?.lap.timeMs ?? 0, two?.lap.timeMs ?? 0)
  // Another lap is compared at the same place, so the clock goes on.
  const [clock] = useState(() => createClock(0, longest, longest / 2, 1))
  useEffect(() => clock.setEnd(longest), [clock, longest])
  const [pointed, setPointed] = useState<number | null>(null)
  if (!one || !two) {
    return (
      <div className="stage">
        <p className="stage-note">Nobody knows when this lap started.</p>
      </div>
    )
  }
  const ghost = (trace: Trace, lap: DriverLap) => ({
    lap,
    startMs: trace.lap.startMs,
    colour: trace.colour,
    speeds: trace.speeds,
  })
  return (
    <>
      <section className="stage" aria-label="Track" data-waiting={isWaiting || undefined}>
        <LapMap
          {...{ replay, clock, pointed }}
          first={ghost(one, first)}
          second={ghost(two, second)}
        />
        <div className="stage-foot">
          <Readouts {...{ replay, clock, cars }} />
          <p className="stage-caption quiet">
            Coloured where one car was at least {WORTH_NAMING_KPH} km/h faster. The dot is{' '}
            {one.name}, the ring is {two.name}, started at the same moment. Both speeds are for the
            place where the dot is.
          </p>
        </div>
      </section>
      <SpeedChart
        {...{ replay, clock, comparison, isWaiting }}
        first={one}
        second={two}
        onPoint={setPointed}
      >
        <PlayButtons clock={clock} speeds={SPEEDS} />
        {children}
        <span className="controls-status">
          {back || (!isWaiting && <FasterBy {...{ comparison }} first={one} second={two} />)}
        </span>
      </SpeedChart>
    </>
  )
}

function LapChoice(props: {
  session: QualifyingSession
  label: string
  lap: QualifyingView['first']
  other: QualifyingView['first']
  nameOf: (driver: string) => string
  colour: string
  onChoose: (lap: DriverLap) => void
}) {
  const { session, label, lap, other, nameOf, colour, onChoose } = props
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
      <span className="swatch" style={{ background: colour }} />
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
        {lap.lap === null && (
          <option value={`${lap.driver} ${lap.lap}`} disabled>
            {nameOf(lap.driver)}, no lap
          </option>
        )}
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

/** The laps that decided between two drivers. Whoever is left open is the best of the others. */
function comparisonOf(session: QualifyingSession, a?: string, b?: string): QualifyingView {
  const first = a ?? session.result[0]?.driver
  const second = b ?? session.result.find((row) => row.driver !== first)?.driver
  if (!first || !second) throw new Error('Qualifying needs two drivers')
  const { view } = getFacts(session, [first, second])
  if (view.page !== 'qualifying') throw new Error('Qualifying facts show qualifying')
  return view
}
