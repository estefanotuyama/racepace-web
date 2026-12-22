import { comparePace, endOfLapMs, explainGap, lapAt } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { type Clock, useClock } from '../playback'
import { gapText, useWidth } from '../ui'
import type { RaceView } from '../view'
import { Controls } from './Controls'
import { GapChart, lapsDone, leadersEnds } from './GapChart'
import { OnePhase } from './OnePhase'
import { PaceChart } from './PaceChart'
import { PaceVerdict } from './PaceVerdict'
import { Phases, phasesIn } from './Phases'
import { Stints } from './Stints'
import { lapScale } from './scale'
import './timeline.css'

export { GapPicture } from './GapPicture'
export { PlayButtons } from './PlayButtons'
export { PointsChart } from './PointsChart'
export { type Run, RunsChart } from './RunsChart'
export { SpeedChart, type Trace } from './SpeedChart'

type Props = {
  session: RaceSession
  view: RaceView
  clock: Clock
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
  /** Takes the place of the lead, when there is something more important to say. */
  children: ReactNode
}

/** The chart is the timeline: press it, drag it or use the arrow keys to move through the race. */
export function Timeline(props: Props) {
  const { session, view, clock, colourOf, nameOf, send, children } = props
  const [box, width] = useWidth<HTMLDivElement>()
  const isSmall = width > 0 && width < 700
  const height = isSmall ? 150 : view.chart === 'gap' ? 172 : 200
  const { pair, laps, rules, others } = view
  const [first, second] = pair
  const scale = lapScale(width, session.lapsPlanned, isSmall)
  const pace = useMemo(
    () => comparePace(session, first, second, { laps, rules }),
    [session, first, second, laps, rules],
  )
  const phases = useMemo(
    () => phasesIn(explainGap(session, first, second, null), nameOf),
    [session, first, second, nameOf],
  )
  const lap = useClock(clock, (c) => lapAt(session, c.now()))
  const chart = { session, pair, others, laps, scale, height, isSmall, colourOf, nameOf }

  return (
    <section className="timeline" aria-label="Timeline">
      <Controls {...{ session, view, clock, colourOf, nameOf, send }}>
        {children || (view.chart === 'gap' && <Lead {...{ session, pair, clock, nameOf }} />)}
      </Controls>
      <div className="chart" ref={box}>
        {width > 0 && (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={
                view.chart === 'gap'
                  ? `Gap between ${nameOf(first)} and ${nameOf(second)}, lap by lap`
                  : `Lap times of ${nameOf(first)} and ${nameOf(second)}`
              }
            >
              {view.chart === 'gap' ? (
                <GapChart {...chart} />
              ) : (
                <PaceChart {...chart} counted={pace.lapsUsed} />
              )}
              <LapNumbers laps={session.lapsPlanned} {...{ scale, height, isSmall }} />
            </svg>
            <Playhead {...{ session, clock, scale, height }} />
            <input
              className="scrubber"
              type="range"
              min={1}
              max={session.lapsPlanned}
              value={lap}
              aria-label="Lap"
              aria-valuetext={`Lap ${lap} of ${session.lapsPlanned}`}
              style={{ left: scale.left, right: scale.right, height: height - 24 }}
              onChange={(event) => {
                clock.pause()
                send({ do: 'go-to-lap', lap: Number(event.target.value) })
              }}
            />
          </>
        )}
      </div>
      {view.chart === 'gap' && width > 0 && !isSmall && (
        <>
          <Phases
            {...{ phases, laps, scale, colourOf, nameOf }}
            onChoose={(chosen) => send({ do: 'choose-laps', laps: chosen })}
          />
          <div>
            {pair.map((driver) => (
              <Stints key={driver} {...{ session, driver, scale }} />
            ))}
          </div>
        </>
      )}
      {view.chart === 'gap' && isSmall && (
        <OnePhase {...{ phases, laps, lap, colourOf, nameOf, send }} />
      )}
      {view.chart === 'pace' && <PaceVerdict {...{ pace, view, nameOf, send }} />}
    </section>
  )
}

function Lead(props: {
  session: RaceSession
  pair: readonly [string, string]
  clock: Clock
  nameOf: (driver: string) => string
}) {
  const { session, pair, clock, nameOf } = props
  const [first, second] = pair
  // Known only when cars cross the line. The replay stops a moment before the end of a lap, which
  // already counts as its end.
  const lap = useClock(clock, (c) => {
    const current = lapAt(session, c.now())
    const isAtEnd = (endOfLapMs(session, current) ?? Number.POSITIVE_INFINITY) <= c.now() + 1
    return isAtEnd ? current : current - 1
  })
  const lead = useMemo(() => {
    if (lap < 1) return null
    const { outcome } = explainGap(session, first, second, [1, lap])
    if (!outcome.found || outcome.values.lead?.is !== 'time') return null
    const ahead = outcome.values.ahead
    return {
      who: ahead?.is === 'driver' ? ahead.driver : null,
      ms: outcome.values.lead.ms,
    }
  }, [session, first, second, lap])
  if (!lead) return null
  return <b>{lead.who ? `${nameOf(lead.who)} ahead by ${gapText(lead.ms)}` : 'Level'}</b>
}

function LapNumbers(props: {
  laps: number
  scale: ReturnType<typeof lapScale>
  height: number
  isSmall: boolean
}) {
  const { laps, scale, height } = props
  const marks = Array.from({ length: Math.floor(laps / 10) + 1 }, (_, i) => i * 10)
  return marks.map((lap) => (
    <text key={lap} className="corner" x={scale.x(lap)} y={height - 8}>
      {lap === 0 ? 'Lap' : lap}
    </text>
  ))
}

/** Moves with the clock on every frame, so it is moved directly and not through React. */
function Playhead(props: {
  session: RaceSession
  clock: Clock
  scale: ReturnType<typeof lapScale>
  height: number
}) {
  const { session, clock, scale, height } = props
  const line = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  const ends = useMemo(() => leadersEnds(session), [session])
  const lap = useClock(clock, (c) => lapAt(session, c.now()))
  useEffect(() => {
    const move = () => {
      const x = scale.x(Math.min(session.lapsPlanned, lapsDone(ends, clock.now())))
      line.current?.style.setProperty('transform', `translate(${x.toFixed(1)}px, 0)`)
      // The label stays inside the chart when the line is at its edge.
      const inside = Math.min(scale.width - 27, Math.max(27, x)) - x
      label.current?.style.setProperty(
        'transform',
        `translateX(calc(-50% + ${inside.toFixed(1)}px))`,
      )
    }
    move()
    return clock.onTick(move)
  }, [session, clock, scale, ends])
  return (
    <div ref={line} className="playhead" style={{ height: height - 20 }} aria-hidden="true">
      <span ref={label}>Lap {lap}</span>
    </div>
  )
}
