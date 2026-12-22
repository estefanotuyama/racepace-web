import type { RaceSession } from '@racepace/core/session'
import type { LapRange } from '@racepace/core/view'
import { lapTimeText } from '../ui'
import { Stoppages } from './GapChart'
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

/** Every lap time of the compared drivers. The laps that do not count are only outlined. */
export function PaceChart(props: Props) {
  const { session, pair, others, laps, counted, scale, height, isSmall, pointed, colourOf } = props
  const [, second] = pair
  const size = isSmall ? 2.6 : 4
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
  const edge = scale.width - scale.right

  return (
    <g>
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

/** From just above the fastest lap to where most laps are, so stops do not squeeze the rest. */
function range(times: readonly number[]): [number, number] {
  const sorted = [...times].sort((x, y) => x - y)
  const fastest = sorted[0] ?? 0
  const usual = sorted[Math.floor(sorted.length * 0.85)] ?? fastest + 1000
  return [fastest - 300, Math.max(usual + 300, fastest + 1500)]
}
