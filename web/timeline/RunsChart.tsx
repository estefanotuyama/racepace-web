import type { SteadyRun } from '@racepace/core/analysis'
import { useState } from 'react'
import { lapTimeText, Tyre, useSize } from '../ui'
import { Reading } from './Reading'
import { roundStep, SMALL_PX } from './scale'
import { usePointed } from './usePointed'

export type Run = SteadyRun & { colour: string; isDashed: boolean; isChosen: boolean }

type Props = { runs: readonly Run[]; nameOf: (driver: string) => string }

const [TOP, BOTTOM] = [14, 30]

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
  const [current, setCurrent] = useState(1)
  const pointed = usePointed((at) => {
    const lap = Math.ceil(((at - left) / (width - left - right)) * longest)
    return lap >= 1 && lap <= longest ? lap : null
  }, current)
  return (
    <div className="runs-chart" ref={box} {...pointed.handlers}>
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
          value={Math.min(current, longest)}
          aria-label="Lap of the run"
          style={{ left, right, height: bottom }}
          onChange={(event) => setCurrent(Number(event.target.value))}
        />
      )}
      {pointed.step !== null && (
        <Reading
          title={`Lap ${pointed.step} of the run`}
          x={x(pointed.step)}
          {...{ width }}
          height={bottom}
          lines={runs.flatMap((run) => {
            const lap = run.laps.find((one) => lapInRun(run, one) === pointed.step)
            if (!run.isChosen || !lap) return []
            return {
              key: `${run.driver}${lap.lap}`,
              colour: run.colour,
              name: nameOf(run.driver),
              value: (
                <>
                  {lapTimeText(lap.ms)} <Tyre tyre={run.tyre} />
                </>
              ),
            }
          })}
        />
      )}
    </div>
  )
}

/** 1 for the first lap of the run. Laps that do not count are counted here. */
const lapInRun = (run: Run, lap: Run['laps'][number] | undefined) =>
  (lap?.lap ?? 1) - (run.laps[0]?.lap ?? 1) + 1
