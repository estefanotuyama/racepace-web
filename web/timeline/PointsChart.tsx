import type { Season } from '@racepace/core/session'
import type { ReactNode } from 'react'
import { useWidth } from '../ui'
import { roundStep } from './scale'

type Props = {
  season: Season
  round: number
  lines: readonly { name: string; colour: string; isDashed: boolean; points: readonly number[] }[]
  nameOf: (name: string) => string
  onRound: (round: number) => void
  /** What stands above the chart. */
  children: ReactNode
}

const TOP = 26
const BOTTOM = 24

/** Points after every round. Press it, drag it or use the arrow keys to go to a round. */
export function PointsChart({ season, round, lines, nameOf, onRound, children }: Props) {
  const [box, width] = useWidth<HTMLDivElement>()
  const isSmall = width > 0 && width < 700
  const height = isSmall ? 200 : 230
  const rounds = season.weekends.length
  const [left, right] = isSmall ? [36, 44] : [46, 110]
  const bottom = height - BOTTOM
  const most = Math.max(50, ...lines.flatMap((line) => line.points)) * 1.04
  const x = (at: number) => left + (at / rounds) * (width - left - right)
  const y = (points: number) => bottom - (points / most) * (bottom - TOP)
  const step = roundStep((bottom - TOP) / most, [10, 25, 50, 100, 200], 30)
  const ticks = Array.from({ length: Math.floor(most / step) }, (_, i) => (i + 1) * step)
  return (
    <section className="timeline" aria-label="Points after every round">
      <div className="controls">{children}</div>
      <div className="chart" ref={box}>
        {width > 0 && (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={`Points of ${lines.map((line) => nameOf(line.name)).join(', ')}`}
            >
              {ticks.map((points) => (
                <g key={points}>
                  <line
                    className="grid"
                    x1={left}
                    x2={width - right}
                    y1={y(points)}
                    y2={y(points)}
                  />
                  <text className="tick" x={left - 8} y={y(points) + 4}>
                    {points}
                  </text>
                </g>
              ))}
              <text className="corner" x={left} y={height - 7}>
                {isSmall ? '' : 'Round'}
              </text>
              {season.weekends.map((weekend) => (
                <text key={weekend.id} className="corner" x={x(weekend.round)} y={height - 7}>
                  {!isSmall || weekend.round % 5 === 0 ? weekend.round : ''}
                </text>
              ))}
              {lines.map(({ name, colour, isDashed, points }) => (
                <path
                  key={name}
                  className="points-line"
                  stroke={colour}
                  strokeDasharray={isDashed ? '7 5' : undefined}
                  d={`M${x(0)} ${y(0)}${points
                    .map((value, i) => `L${x(i + 1)} ${y(value)}`)
                    .join('')}`}
                />
              ))}
              {endLabels(lines.map((line) => ({ ...line, y: y(line.points.at(-1) ?? 0) }))).map(
                (label) => (
                  <text key={label.name} className="label-end" x={x(rounds) + 10} y={label.y + 4}>
                    {isSmall ? label.name.slice(0, 3).toUpperCase() : nameOf(label.name)}
                  </text>
                ),
              )}
              <g className="round-mark" transform={`translate(${x(round)}, 0)`}>
                <line x1="0" x2="0" y1="18" y2={bottom + 4} />
                <rect x="-36" y="0" width="72" height="19" rx="3" />
                <text x="0" y="14">
                  Round {round}
                </text>
              </g>
            </svg>
            <input
              className="scrubber"
              type="range"
              min={1}
              max={rounds}
              value={round}
              aria-label="Round"
              aria-valuetext={`Round ${round}, ${season.weekends[round - 1]?.name}`}
              style={{ left: x(1), width: x(rounds) - x(1), height: height - BOTTOM }}
              onChange={(event) => onRound(Number(event.target.value))}
            />
          </>
        )}
      </div>
    </section>
  )
}

/** Moves names apart that would lie on each other, from the top down. */
function endLabels<T extends { y: number }>(labels: readonly T[]): T[] {
  let last = Number.NEGATIVE_INFINITY
  return [...labels]
    .sort((a, b) => a.y - b.y)
    .map((label) => {
      last = Math.max(label.y, last + 15)
      return { ...label, y: last }
    })
}
