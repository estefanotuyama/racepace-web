import { gapByLap } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import type { LapRange } from '@racepace/core/view'
import { useId, useMemo } from 'react'
import { Mark } from './Reading'
import { type LapScale, roundStep, spread } from './scale'

type Props = {
  session: RaceSession
  pair: readonly [string, string]
  others: readonly string[]
  laps: LapRange | null
  scale: LapScale
  height: number
  isSmall: boolean
  /** The lap somebody points at. */
  pointed?: number | null
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
}

/** Never zoom in further than this, so a close fight looks close. */
const LEAST_SECONDS = 8
const TOP = 22
const BOTTOM = 24
const STEPS_S = [1, 2, 5, 10, 20, 30, 60, 120]

/** The gap between two drivers, filled with the colour of whoever is ahead. */
export function GapChart(props: Props) {
  const { session, pair, others, laps, scale, height, isSmall, pointed, colourOf, nameOf } = props
  const [first, second] = pair
  const stripes = useId()
  const areTeammates = colourOf(first) === colourOf(second)
  // Drawn with the second driver up, so a gap that closes comes down towards the line.
  const gaps = useMemo(
    () => gapByLap(session, first, second).map((ms) => (ms === null ? null : -ms / 1000)),
    [session, first, second],
  )
  const lines = useMemo(
    () =>
      others.map((driver) => ({
        driver,
        gaps: gapByLap(session, first, driver).map((ms) => (ms === null ? null : -ms / 1000)),
      })),
    [session, first, others],
  )
  const known = gaps.flatMap((gap) => gap ?? [])
  const [low, high] = span(Math.min(0, ...known), Math.max(0, ...known))
  const bottom = height - BOTTOM
  const y = (seconds: number) => TOP + ((high - seconds) / (high - low)) * (bottom - TOP)
  const zero = y(0)
  const step = roundStep((bottom - TOP) / (high - low), STEPS_S)
  const ticks: number[] = []
  for (let tick = Math.ceil(low / step); tick * step <= high; tick++) {
    if (tick !== 0) ticks.push(tick * step)
  }
  const drawn = lines.map(({ driver, gaps: line }) => ({
    driver,
    points: line.map((gap, lap): readonly [number, number] | null =>
      gap === null || gap > high || gap < low ? null : [scale.x(lap), y(gap)],
    ),
  }))
  const names = spread(
    drawn.flatMap(({ driver, points }) => {
      const end = points.findLast((point) => point !== null)
      return end ? [{ driver, x: end[0], y: end[1] }] : []
    }),
    TOP,
    bottom,
  )
  const nameY = Math.min(Math.max(zero, TOP + 20), bottom - 14)
  const edge = scale.width - scale.right
  const fillOf = (isSecondAhead: boolean) =>
    isSecondAhead ? (areTeammates ? `url(#${stripes})` : colourOf(second)) : colourOf(first)

  const pointedGap = pointed == null ? null : gaps[pointed]

  return (
    <g>
      {areTeammates && (
        <pattern
          id={stripes}
          width="7"
          height="7"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="7" height="7" fill="var(--surface)" />
          <rect width="4" height="7" fill={colourOf(second)} />
        </pattern>
      )}
      <Stoppages session={session} scale={scale} top={TOP} bottom={bottom} isSmall={isSmall} />
      {laps && (
        <rect
          className="chosen-laps"
          x={scale.x(laps[0] - 1)}
          width={scale.x(laps[1]) - scale.x(laps[0] - 1)}
          y={TOP - 6}
          height={bottom - TOP + 6}
        />
      )}
      {ticks.map((tick) => (
        <g key={tick}>
          <line className="grid" x1={scale.left} x2={edge} y1={y(tick)} y2={y(tick)} />
          <text className="tick" x={scale.left - 8} y={y(tick) + 4}>
            {Math.abs(tick)} s
          </text>
        </g>
      ))}
      {areas(gaps).map((area) => (
        <path
          key={area[0]?.lap}
          d={`M${scale.x(area[0]?.lap ?? 0)} ${zero}${area
            .map((p) => `L${scale.x(p.lap)} ${y(p.gap)}`)
            .join('')}L${scale.x(area.at(-1)?.lap ?? 0)} ${zero}Z`}
          fill={fillOf(area.some((p) => p.gap > 0))}
        />
      ))}
      {drawn.map(({ driver, points }) => (
        <OtherLine key={driver} colour={colourOf(driver)} points={points} />
      ))}
      {names.map(({ driver, x, y: at }) => (
        <text key={driver} className="label label-over" x={x - 4} y={at - 5} textAnchor="end">
          {driver}
        </text>
      ))}
      <line className="axis" x1={scale.left} x2={edge} y1={zero} y2={zero} />
      <text className="tick tick-zero" x={scale.left - 8} y={zero + 4}>
        0
      </text>
      {pointed != null &&
        drawn.map(({ driver, points }) => {
          const at = points[pointed]
          return at && <Mark key={driver} x={at[0]} y={at[1]} colour={colourOf(driver)} />
        })}
      {pointed != null && pointedGap != null && (
        <Mark
          x={scale.x(pointed)}
          y={y(pointedGap)}
          colour={colourOf(pointedGap > 0 ? second : first)}
        />
      )}
      {!isSmall && (
        <>
          <Ahead x={edge + 10} y={nameY - 9} name={nameOf(second)} fill={fillOf(true)} />
          <Ahead x={edge + 10} y={nameY + 17} name={nameOf(first)} fill={fillOf(false)} />
        </>
      )}
    </g>
  )
}

function span(low: number, high: number): [number, number] {
  const room = (high - low) * 0.08
  const missing = Math.max(0, LEAST_SECONDS - (high - low + 2 * room)) / 2
  return [low - room - missing, high + room + missing]
}

type GapPoint = { lap: number; gap: number }

/** One area for every stretch with the same driver ahead. A hole in the data ends an area too. */
function areas(gaps: readonly (number | null)[]): GapPoint[][] {
  const found: GapPoint[][] = []
  let open: GapPoint[] = []
  const close = () => {
    if (open.some((point) => point.gap !== 0)) found.push(open)
    open = []
  }
  for (const [lap, gap] of gaps.entries()) {
    if (gap === null) {
      close()
      continue
    }
    const before = open.at(-1)
    if (before && before.gap * gap < 0) {
      const crossing = { lap: lap - 1 + before.gap / (before.gap - gap), gap: 0 }
      open.push(crossing)
      close()
      open.push(crossing)
    }
    open.push({ lap, gap })
  }
  close()
  return found
}

function Ahead({ x, y, name, fill }: { x: number; y: number; name: string; fill: string }) {
  return (
    <g>
      <rect x={x} y={y - 10} width="10" height="10" fill={fill} />
      <text className="label" x={x + 15} y={y}>
        {name}
      </text>
    </g>
  )
}

function OtherLine(props: {
  colour: string
  points: readonly (readonly [number, number] | null)[]
}) {
  const { colour, points } = props
  const d = points
    .map((point, i) => (point ? `${points[i - 1] ? 'L' : 'M'}${point.join(' ')}` : ''))
    .join('')
  return <path className="other-line" d={d} stroke={colour} />
}

const STOPPAGES: Record<string, string> = {
  'virtual-safety-car': 'VSC',
  'safety-car': 'SC',
  red: 'Red flag',
}

/** The laps the leader was on while the race was slowed down or stopped. */
export function Stoppages(props: {
  session: RaceSession
  scale: LapScale
  top: number
  bottom: number
  isSmall: boolean
}) {
  const { session, scale, top, bottom, isSmall } = props
  const ends = useMemo(() => leadersEnds(session), [session])
  return session.intervals
    .filter(({ state }) => state in STOPPAGES)
    .map(({ state, startMs, endMs }, i, all) => {
      const [from, to] = [scale.x(lapsDone(ends, startMs)), scale.x(lapsDone(ends, endMs))]
      const next = all[i + 1]
      // A safety car often turns into a red flag. Then only the red flag is named.
      const hasRoom = !next || scale.x(lapsDone(ends, next.startMs)) - from > 40
      return (
        <g key={startMs}>
          <rect
            className={state === 'red' ? 'stoppage stoppage-red' : 'stoppage'}
            x={from}
            width={Math.max(3, to - from)}
            y={top}
            height={bottom - top}
          />
          {!isSmall && hasRoom && (
            <text className="corner" x={(from + to) / 2} y={top - 5}>
              {STOPPAGES[state]}
            </text>
          )}
        </g>
      )
    })
}

/** When the first car ended each lap, from the start of the race. */
export function leadersEnds(session: RaceSession): number[] {
  const ends = [session.lightsOutMs]
  for (const { lap, endMs } of session.laps) {
    if (endMs !== null) ends[lap] = Math.min(ends[lap] ?? endMs, endMs)
  }
  return Array.from(ends, (end, lap) => end ?? ends[lap - 1] ?? session.lightsOutMs)
}

/** Laps the leader had done at a moment, with the part of the lap under way. */
export function lapsDone(ends: readonly number[], atMs: number): number {
  const lap = ends.findLastIndex((end) => end <= atMs)
  if (lap < 0) return 0
  const [from, to] = [ends[lap] ?? atMs, ends[lap + 1]]
  return to === undefined ? lap : lap + (atMs - from) / (to - from)
}
