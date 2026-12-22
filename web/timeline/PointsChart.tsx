import type { Season } from '@racepace/core/session'
import type { ReactNode } from 'react'
import { useSize, weekendName } from '../ui'
import { type Columns, Guide, Mark, Reading } from './Reading'
import { roundStep, SMALL_PX, spread } from './scale'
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
/** Wide enough for `Round 16, Kuala Lumpur` and for `Red Bull Racing 442`. */
const COLUMNS: Columns = { place: 184, named: 162, coded: 90, beside: 418, rows: 1 }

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
  })
  const read = pointed.step ?? round
  const weekend = season.weekends[read - 1]
  return (
    <section className="timeline" aria-label="Points after every round">
      <div className="controls">{children}</div>
      <Reading
        {...{ width, left, isSmall }}
        columns={COLUMNS}
        place={`Round ${read}${weekend ? `, ${weekendName(weekend)}` : ''}`}
        lines={lines.map((line) => ({
          key: line.name,
          colour: line.colour,
          name: nameOf(line.name),
          code: codeOf(line.name),
          value: <b>{line.points[read - 1] ?? 0}</b>,
        }))}
      />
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
              {spread(
                lines.map((line) => ({ ...line, y: y(line.points.at(-1) ?? 0) })),
                TOP,
                bottom,
              ).map((label) => (
                <text key={label.name} className="label-end" x={x(rounds) + 10} y={label.y + 4}>
                  {isSmall ? codeOf(label.name) : nameOf(label.name)}
                </text>
              ))}
              {pointed.step !== null &&
                lines.map(({ name, colour, points }) => (
                  <Mark key={name} x={x(read)} y={y(points[read - 1] ?? 0)} {...{ colour }} />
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
              <Guide x={x(pointed.step)} {...{ width }} height={bottom}>
                {`Round ${pointed.step}`}
              </Guide>
            )}
          </>
        )}
      </div>
    </section>
  )
}

/** A driver already is a code, and a team is known by its first letters. */
const codeOf = (name: string) => name.slice(0, 3).toUpperCase()
