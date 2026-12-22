import type { RaceSession } from '@racepace/core/session'
import type { LapRange } from '@racepace/core/view'
import { useId } from 'react'
import { lapTimeText } from '../ui'
import { Stoppages } from './GapChart'
import { Stripes } from './Stripes'
import { type LapScale, roundStep } from './scale'

type Props = {
  session: RaceSession
  pair: readonly [string, string]
  others: readonly string[]
  laps: LapRange | null
  /** The laps the comparison counts. */
  counted: readonly number[]
  scale: LapScale
  height: number
  isSmall: boolean
  /** The lap somebody points at. */
  pointed: number | null
  colourOf: (driver: string) => string
}

const TOP = 22
const BOTTOM = 24
const STEPS_S = [0.2, 0.5, 1, 2, 5, 10]

/**
 * Every lap time of the compared drivers, filled between them with the colour of whoever was faster.
 * The laps that do not count are only outlined, and they interrupt the lines.
 */
export function PaceChart(props: Props) {
  const { session, pair, others, laps, counted, scale, height, isSmall, pointed, colourOf } = props
  const [first, second] = pair
  const stripes = useId()
  const areTeammates = colourOf(first) === colourOf(second)
  const size = isSmall ? 2 : 3
  const timesOf = (driver: string) =>
    session.laps.flatMap((lap) =>
      lap.driver === driver && lap.timeMs !== null ? [{ lap: lap.lap, ms: lap.timeMs }] : [],
    )
  const compared = pair.flatMap((driver) => timesOf(driver).map((lap) => ({ ...lap, driver })))
  const [low, high] = range(compared.map((lap) => lap.ms))
  const bottom = height - BOTTOM
  // Faster is higher, and slow laps such as stops wait at the bottom edge.
  const y = (ms: number) => TOP + Math.min(1, (ms - low) / (high - low)) * (bottom - TOP)
  // A small chart has room for whole seconds only.
  const steps = isSmall ? STEPS_S.filter((seconds) => seconds >= 1) : STEPS_S
  const step = roundStep((bottom - TOP) / ((high - low) / 1000), steps) * 1000
  const ticks: number[] = []
  for (let ms = Math.ceil(low / step) * step; ms <= high; ms += step) ticks.push(ms)
  const isCounted = new Set(counted)
  const [firstMs, secondMs] = pair.map(
    (driver) => new Map(timesOf(driver).map((lap) => [lap.lap, lap.ms])),
  )
  const stretches = inARow(counted).map((stretch) =>
    stretch.flatMap((lap): Place[] => {
      const [a, b] = [firstMs?.get(lap), secondMs?.get(lap)]
      return a == null || b == null ? [] : [{ x: scale.x(lap - 0.5), first: y(a), second: y(b) }]
    }),
  )
  /** The faster time is higher, and higher is a smaller number. */
  const colourAt = (places: readonly Place[]) =>
    places.some((place) => place.first < place.second)
      ? colourOf(first)
      : areTeammates
        ? `url(#${stripes})`
        : colourOf(second)
  const edge = scale.width - scale.right

  return (
    <g>
      {areTeammates && <Stripes id={stripes} colour={colourOf(second)} />}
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
      {ticks.map((ms) => (
        <g key={ms}>
          <line className="grid" x1={scale.left} x2={edge} y1={y(ms)} y2={y(ms)} />
          <text className="tick" x={scale.left - 8} y={y(ms) + 4}>
            {lapTimeText(ms).slice(0, isSmall ? 4 : 6)}
          </text>
        </g>
      ))}
      {stretches.flatMap(between).map((area) => (
        <path
          key={area[0]?.x}
          className="faster-area"
          d={`M${[
            ...area.map(({ x, first: at }) => `${x} ${at}`),
            ...area.toReversed().map(({ x, second: at }) => `${x} ${at}`),
          ].join('L')}Z`}
          fill={colourAt(area)}
        />
      ))}
      {others.map((driver) => (
        <path
          key={driver}
          className="other-line"
          stroke={colourOf(driver)}
          d={timesOf(driver)
            .map((lap, i) => `${i ? 'L' : 'M'}${scale.x(lap.lap - 0.5)} ${y(lap.ms)}`)
            .join('')}
        />
      ))}
      {stretches.map((stretch) => {
        const [only, next] = stretch
        if (!only) return null
        // A lap on its own has no line, so its two times are joined.
        if (!next) {
          return (
            <line
              key={only.x}
              className="faster-lap"
              x1={only.x}
              x2={only.x}
              y1={only.first}
              y2={only.second}
              stroke={colourAt(stretch)}
            />
          )
        }
        const line = (who: 'first' | 'second') =>
          `M${stretch.map((place) => `${place.x} ${place[who]}`).join('L')}`
        return (
          <g key={only.x} className="pace-lines">
            <path d={line('second')} stroke={colourOf(second)} data-dashed={areTeammates} />
            <path d={line('first')} stroke={colourOf(first)} />
          </g>
        )
      })}
      {compared.map(({ driver, lap, ms }) => (
        <rect
          key={`${driver}${lap}`}
          x={-size}
          y={-size}
          width={size * 2}
          height={size * 2}
          // Circles for the first driver and diamonds for the second, so colour is not all there is.
          rx={driver === second ? 0 : size}
          transform={`translate(${scale.x(lap - 0.5)} ${y(ms)}) rotate(45)`}
          className={isCounted.has(lap) ? 'lap-counted' : 'lap-left-out'}
          data-pointed={lap === pointed}
          stroke={colourOf(driver)}
          fill={isCounted.has(lap) ? colourOf(driver) : 'var(--ground)'}
        />
      ))}
    </g>
  )
}

/** Where a lap is on the chart: the heights of both times. */
type Place = { x: number; first: number; second: number }

/** `[3, 4, 5, 9]` is two stretches, because the laps between them do not count. */
function inARow(laps: readonly number[]): number[][] {
  const found: number[][] = []
  for (const lap of [...laps].sort((a, b) => a - b)) {
    const open = found.at(-1)
    if (open?.at(-1) === lap - 1) open.push(lap)
    else found.push([lap])
  }
  return found
}

/** The areas between the two lines, cut where the lines meet, so each has one faster driver. */
function between(stretch: readonly Place[]): Place[][] {
  const found: Place[][] = [[]]
  for (const [i, place] of stretch.entries()) {
    found.at(-1)?.push(place)
    if (place.first === place.second) found.push([place])
    const next = stretch[i + 1]
    if (!next) break
    const [now, then] = [place.first - place.second, next.first - next.second]
    if (now * then >= 0) continue
    const share = now / (now - then)
    const at = place.first + (next.first - place.first) * share
    const crossing = { x: place.x + (next.x - place.x) * share, first: at, second: at }
    found.at(-1)?.push(crossing)
    found.push([crossing])
  }
  // Between two laps with the same time there is nothing to fill.
  return found.filter((area) => area.some((place) => place.first !== place.second) && area[1])
}

/** From just above the fastest lap to where most laps are, so stops do not squeeze the rest. */
function range(times: readonly number[]): [number, number] {
  const sorted = [...times].sort((x, y) => x - y)
  const fastest = sorted[0] ?? 0
  const usual = sorted[Math.floor(sorted.length * 0.85)] ?? fastest + 1000
  return [fastest - 300, Math.max(usual + 300, fastest + 1500)]
}
