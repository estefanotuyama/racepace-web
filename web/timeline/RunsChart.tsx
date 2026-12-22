import type { SteadyRun } from '@racepace/core/analysis'
import { lapTimeText, useWidth } from '../ui'
import { roundStep } from './scale'

export type Run = SteadyRun & { colour: string; isDashed: boolean; isChosen: boolean }

const [TOP, BOTTOM] = [14, 30]

/** Every long run from its first lap, so tyres of the same age stand above each other. */
export function RunsChart({ runs }: { runs: readonly Run[] }) {
  const [box, width] = useWidth<HTMLDivElement>()
  const isSmall = width > 0 && width < 500
  const height = isSmall ? 260 : 600
  const [left, right] = isSmall ? [40, 40] : [56, 60]
  const longest = Math.max(1, ...runs.map((run) => run.laps.length))
  const times = runs.flatMap((run) => run.laps.map((lap) => lap.ms))
  const [low, high] = [Math.min(...times) - 200, Math.max(...times) + 200]
  const bottom = height - BOTTOM
  const x = (lap: number) => left + ((lap - 0.5) / longest) * (width - left - right)
  const y = (ms: number) => TOP + ((ms - low) / (high - low)) * (bottom - TOP)
  const step = roundStep((bottom - TOP) / ((high - low) / 1000), [0.2, 0.5, 1, 2, 5], 40) * 1000
  const ticks: number[] = []
  for (let ms = Math.ceil(low / step) * step; ms <= high; ms += step) ticks.push(ms)
  // The chosen runs are drawn last, over the others.
  const inOrder = [...runs].sort((a, b) => Number(a.isChosen) - Number(b.isChosen))
  return (
    <div className="runs-chart" ref={box}>
      {width > 0 && runs.length > 0 && (
        <svg
          width={width}
          height={height}
          role="img"
          aria-label="Lap times through each long run, faster is higher"
        >
          {ticks.map((ms) => (
            <g key={ms}>
              <line className="grid" x1={left} x2={width - right} y1={y(ms)} y2={y(ms)} />
              <text className="tick" x={left - 8} y={y(ms) + 4}>
                {lapTimeText(ms).slice(0, 6)}
              </text>
            </g>
          ))}
          {inOrder.map((run) => (
            <g
              key={`${run.driver}${run.laps[0]?.lap}`}
              className={run.isChosen ? 'run-chosen' : 'run'}
            >
              <polyline
                stroke={run.isChosen ? run.colour : 'var(--line)'}
                strokeDasharray={run.isDashed ? '7 5' : undefined}
                points={run.laps.map(({ ms }, i) => `${x(i + 1)},${y(ms)}`).join(' ')}
              />
              {run.isChosen && (
                <text
                  className="label-end label-over"
                  x={x(run.laps.length) + 8}
                  y={y(run.laps.at(-1)?.ms ?? low) + 4}
                >
                  {run.driver}
                </text>
              )}
            </g>
          ))}
          {Array.from({ length: longest }, (_, i) => i + 1)
            .filter((lap) => !isSmall || lap % 3 === 1)
            .map((lap) => (
              <text key={lap} className="corner" x={x(lap)} y={height - 8}>
                {lap}
              </text>
            ))}
          <text className="tick" x={left - 8} y={height - 8}>
            Lap
          </text>
        </svg>
      )}
    </div>
  )
}
