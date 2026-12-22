import type { SteadyRun } from '@racepace/core/analysis'
import { type PointerEvent, useState } from 'react'
import { lapTimeText, Tyre, useSize } from '../ui'
import { type Columns, Guide, Mark, Reading } from './Reading'
import { roundStep, SMALL_PX } from './scale'

export type Run = SteadyRun & { colour: string; isDashed: boolean; isChosen: boolean }

type Props = { runs: readonly Run[]; nameOf: (driver: string) => string }

const [TOP, BOTTOM] = [22, 30]
/** Wide enough for `Lap 14 of the run`. */
const COLUMNS: Columns = { place: 128, named: 196, coded: 146, beside: 642, rows: 2 }

/** Every long run from its first lap, so tyres of the same age stand above each other. */
export function RunsChart({ runs, nameOf }: Props) {
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width > 0 && width < SMALL_PX
  const [left, right] = isSmall ? [48, 40] : [56, 60]
  const longest = Math.max(1, ...runs.map((run) => lapInRun(run, run.laps.at(-1))))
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
  // Nothing plays here, so the chart stays on the lap somebody pointed at last.
  const [chosen, setChosen] = useState(1)
  const read = Math.min(chosen, longest)
  const point = ({ clientX, currentTarget }: PointerEvent<HTMLElement>) => {
    const at = clientX - currentTarget.getBoundingClientRect().left
    const lap = Math.ceil(((at - left) / (width - left - right)) * longest)
    if (lap >= 1 && lap <= longest) setChosen(lap)
  }
  const marked = runs
    .filter((run) => run.isChosen)
    .map((run) => ({ ...run, lap: run.laps.find((lap) => lapInRun(run, lap) === read) }))
  return (
    <>
      <Reading
        {...{ width, isSmall }}
        left={0}
        columns={COLUMNS}
        place={`Lap ${read} of the run`}
        lines={marked.map(({ driver, colour, tyre, laps, lap }) => ({
          key: `${driver}${laps[0]?.lap}`,
          colour,
          name: nameOf(driver),
          code: driver,
          value: lap ? (
            <>
              {lapTimeText(lap.ms)} <Tyre tyre={tyre} />
            </>
          ) : (
            '–'
          ),
        }))}
      />
      <div className="runs-chart" ref={box} onPointerMove={point} onPointerDown={point}>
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
                <path
                  stroke={run.isChosen ? run.colour : 'var(--line)'}
                  strokeDasharray={run.isDashed ? '7 5' : undefined}
                  d={run.laps
                    .map((lap, i) => {
                      // A lap taken easy leaves a gap in the line.
                      const goesOn = run.laps[i - 1]?.lap === lap.lap - 1
                      return `${goesOn ? 'L' : 'M'}${x(lapInRun(run, lap))} ${y(lap.ms)}`
                    })
                    .join('')}
                />
                {run.isChosen &&
                  run.laps.map((lap) => (
                    <circle
                      key={lap.lap}
                      cx={x(lapInRun(run, lap))}
                      cy={y(lap.ms)}
                      r={isSmall ? 2.5 : 3.5}
                      fill={run.colour}
                    />
                  ))}
                {run.isChosen && (
                  <text
                    className="label-end label-over"
                    x={x(lapInRun(run, run.laps.at(-1))) + 8}
                    y={y(run.laps.at(-1)?.ms ?? low) + 4}
                  >
                    {run.driver}
                  </text>
                )}
              </g>
            ))}
            {marked.map(
              ({ driver, colour, lap }) =>
                lap && (
                  <Mark key={`${driver}${lap.lap}`} x={x(read)} y={y(lap.ms)} {...{ colour }} />
                ),
            )}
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
        {width > 0 && runs.length > 0 && (
          <input
            className="scrubber"
            type="range"
            min={1}
            max={longest}
            value={read}
            aria-label="Lap of the run"
            style={{ left, right, height: bottom }}
            onChange={(event) => setChosen(Number(event.target.value))}
          />
        )}
        {width > 0 && runs.length > 0 && (
          <Guide x={x(read)} {...{ width }} height={bottom}>
            {`Lap ${read}`}
          </Guide>
        )}
      </div>
    </>
  )
}

/** 1 for the first lap of the run. Laps that do not count are counted here. */
const lapInRun = (run: Run, lap: Run['laps'][number] | undefined) =>
  (lap?.lap ?? 1) - (run.laps[0]?.lap ?? 1) + 1
