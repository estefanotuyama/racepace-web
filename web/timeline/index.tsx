import { comparePace, endOfLapMs, explainGap, lapAt } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { type Clock, useClock } from '../playback'
import { useSize } from '../ui'
import type { RaceView } from '../view'
import { Controls } from './Controls'
import { GapChart, lapsDone, leadersEnds } from './GapChart'
import { LAP_COLUMNS, LapReading } from './LapReading'
import { OnePhase } from './OnePhase'
import { PaceChart } from './PaceChart'
import { PaceVerdict } from './PaceVerdict'
import { gainedText, lapsText, Phases, phasesIn } from './Phases'
import { Guide, Reading } from './Reading'
import { Stints } from './Stints'
import { lapScale, SMALL_PX } from './scale'
import { usePointed } from './usePointed'
import './timeline.css'

export { ChooseNote } from './ChooseNote'
export { GapPicture } from './GapPicture'
export { PlayButtons } from './PlayButtons'
export { PointsChart } from './PointsChart'
export { type Run, RunsChart } from './RunsChart'
export { FasterBy, Sectors } from './Sectors'
export { SpeedChart, type Trace } from './SpeedChart'

type Props = {
  session: RaceSession
  view: RaceView
  /** The compared drivers. One of them can still be missing. */
  chosen: readonly string[]
  clock: Clock
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
  /** What stands at the right of the controls. */
  children: ReactNode
}

/** The chart is the timeline: press it, drag it or use the arrow keys to move through the race. */
export function Timeline(props: Props) {
  const { session, view, chosen, clock, colourOf, nameOf, send, children } = props
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width > 0 && width < SMALL_PX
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
  // Gaps and lap times are known when a lap is over. The replay stops a moment before the end of a
  // lap, which already counts as its end.
  const lapDone = useClock(clock, (c) => {
    const current = lapAt(session, c.now())
    const isAtEnd = (endOfLapMs(session, current) ?? Number.POSITIVE_INFINITY) <= c.now() + 1
    return isAtEnd ? current : current - 1
  })
  const isMoving = useClock(clock, (c) => c.isPlaying())
  const isGap = view.chart === 'gap'
  // The gap is known where a lap ends, and a lap time belongs to the whole lap.
  const pointed = usePointed((x) => {
    const laps = scale.lapsAt(x)
    return isGap ? Math.round(laps) : Math.max(1, Math.ceil(laps))
  })
  // Only its first lap is kept, because another pair of drivers changes what happened in it.
  const [phaseFrom, setPhaseFrom] = useState<number | null>(null)
  const phase =
    isGap && pointed.step === null ? phases.find(({ from }) => from === phaseFrom) : undefined
  const line = { width, left: scale.left, isSmall, isMoving }
  const chart = {
    ...{ session, pair, others, laps, scale, height, isSmall, colourOf, nameOf },
    pointed: pointed.step,
  }

  return (
    <section
      className="timeline"
      aria-label="Timeline"
      data-waiting={chosen.length < 2 || undefined}
    >
      <Controls {...{ session, view, chosen, clock, colourOf, nameOf, send }}>{children}</Controls>
      {phase ? (
        <Reading
          {...line}
          columns={LAP_COLUMNS}
          place={lapsText(phase)}
          says={<b>{gainedText(phase, nameOf)}</b>}
          lines={[]}
          note={phase.name}
        />
      ) : (
        <LapReading
          {...{ ...line, session, pair, others, colourOf, nameOf }}
          lap={pointed.step ?? (isGap ? lapDone : Math.max(1, lapDone))}
          pace={isGap ? null : pace}
        />
      )}
      <div className={isGap ? 'chart' : 'chart chart-pace'} ref={box} {...pointed.handlers}>
        {width > 0 && (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={
                isGap
                  ? `Gap between ${nameOf(first)} and ${nameOf(second)}, lap by lap`
                  : `Lap times of ${nameOf(first)} and ${nameOf(second)}`
              }
            >
              {isGap ? <GapChart {...chart} /> : <PaceChart {...chart} counted={pace.lapsUsed} />}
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
              // A gap stands where its lap ends, so lap 1 is not at the left edge.
              style={
                isGap
                  ? {
                      left: scale.x(1),
                      width: scale.x(session.lapsPlanned) - scale.x(1) + 2,
                      height: height - 24,
                    }
                  : { left: scale.left, right: scale.right, height: height - 24 }
              }
              onChange={(event) => {
                clock.pause()
                send({ do: 'go-to-lap', lap: Number(event.target.value) })
              }}
            />
            {pointed.step !== null && (
              <Guide
                x={scale.x(isGap ? pointed.step : pointed.step - 0.5)}
                {...{ width }}
                height={height - 24}
              >
                {pointed.step === 0 ? 'Start' : `Lap ${pointed.step}`}
              </Guide>
            )}
          </>
        )}
      </div>
      {isGap && width > 0 && !isSmall && (
        <>
          <Phases
            {...{ phases, laps, scale, colourOf, nameOf }}
            onRead={setPhaseFrom}
            onChoose={(chosen) => send({ do: 'choose-laps', laps: chosen })}
          />
          <div>
            {pair.map((driver) => (
              <Stints key={driver} {...{ session, driver, scale }} />
            ))}
          </div>
        </>
      )}
      {isGap && isSmall && <OnePhase {...{ phases, laps, lap, colourOf, nameOf, send }} />}
      {!isGap && <PaceVerdict {...{ pace, view, nameOf, send }} />}
    </section>
  )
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
