import type { Season } from '@racepace/core/session'
import type { ReactNode } from 'react'
import { useSize, weekendName } from '../ui'
import { Reading } from './Reading'
import { roundStep, SMALL_PX } from './scale'
import { usePointed } from './usePointed'

type Line = { name: string; colour: string; isDashed: boolean; points: readonly number[] }

type Props = {
  season: Season
  round: number
  lines: readonly Line[]
  nameOf: (name: string) => string
  onRound: (round: number) => void
  /** What stands above the chart. */
  children: ReactNode
}

const TOP = 26
const BOTTOM = 24
const LABEL_PX = 15
/** More would cover the chart they are about. */
const MOST_VALUES = 8

/** Points after every round. Press it, drag it or use the arrow keys to go to a round. */
export function PointsChart({ season, round, lines, nameOf, onRound, children }: Props) {
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width > 0 && width < SMALL_PX
  const rounds = season.weekends.length
  const [left, right] = isSmall ? [36, 44] : [46, 110]
  const bottom = height - BOTTOM
  const most = Math.max(50, ...lines.flatMap((line) => line.points)) * 1.04
  const x = (at: number) => left + (at / rounds) * (width - left - right)
  const y = (points: number) => bottom - (points / most) * (bottom - TOP)
  const step = roundStep((bottom - TOP) / most, [10, 25, 50, 100, 200], 30)
  const ticks = Array.from({ length: Math.floor(most / step) }, (_, i) => (i + 1) * step)
  const pointed = usePointed((at) => {
    const nearest = Math.round(((at - left) / (width - left - right)) * rounds)
    return Math.min(rounds, Math.max(1, nearest))
  }, round)
  return (
    <section className="timeline" aria-label="Points after every round">
      <div className="controls">{children}</div>
      <div className="chart chart-points" ref={box} {...pointed.handlers}>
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
              {endLabels(
                lines.map((line) => ({ ...line, y: y(line.points.at(-1) ?? 0) })),
                TOP,
                bottom,
              ).map((label) => (
                <text key={label.name} className="label-end" x={x(rounds) + 10} y={label.y + 4}>
                  {isSmall ? label.name.slice(0, 3).toUpperCase() : nameOf(label.name)}
                </text>
              ))}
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
            {pointed.step !== null && (
              <RoundReading
                {...{ season, lines, nameOf, width }}
                round={pointed.step}
                x={x(pointed.step)}
                height={bottom}
              />
            )}
          </>
        )}
      </div>
    </section>
  )
}

function RoundReading(
  props: Pick<Props, 'season' | 'lines' | 'nameOf' | 'round'> & {
    x: number
    width: number
    height: number
  },
) {
  const { season, lines, nameOf, round, ...place } = props
  const weekend = season.weekends[round - 1]
  if (!weekend) return null
  const pointsOf = (line: Line) => line.points[round - 1] ?? 0
  const sorted = [...lines].sort((a, b) => pointsOf(b) - pointsOf(a))
  return (
    <Reading
      {...place}
      title={`Round ${round}, ${weekendName(weekend)}`}
      lines={sorted.slice(0, MOST_VALUES).map((line) => ({
        key: line.name,
        colour: line.colour,
        name: nameOf(line.name),
        value: <b>{pointsOf(line)}</b>,
      }))}
    >
      {sorted.length > MOST_VALUES && (
        <span className="quiet">
          The first {MOST_VALUES} of {sorted.length}
        </span>
      )}
      {sorted.length === 0 && <span className="quiet">Press a name in the list to draw it</span>}
    </Reading>
  )
}

/**
 * Moves names apart that would lie on each other, without leaving the chart. When there are more
 * names than room, the ones with the most points are named.
 */
function endLabels<T extends { y: number }>(
  labels: readonly T[],
  top: number,
  bottom: number,
): T[] {
  const room = Math.floor((bottom - top) / LABEL_PX) + 1
  const named = [...labels].sort((a, b) => a.y - b.y).slice(0, room)
  const placed: T[] = []
  for (const label of named) {
    const above = placed.at(-1)?.y ?? Number.NEGATIVE_INFINITY
    placed.push({ ...label, y: Math.max(label.y, above + LABEL_PX) })
  }
  let below = Number.POSITIVE_INFINITY
  return placed.toReversed().map((label) => {
    below = Math.min(label.y, bottom, below - LABEL_PX)
    return { ...label, y: below }
  })
}
