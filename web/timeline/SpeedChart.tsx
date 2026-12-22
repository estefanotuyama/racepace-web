import type { Evidence } from '@racepace/core/analysis'
import type { Lap, Replay } from '@racepace/core/session'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { type Clock, carsOf, useClock } from '../playback'
import { lapTimeText, useSize } from '../ui'
import { Reading } from './Reading'
import { SMALL_PX } from './scale'
import { usePointed } from './usePointed'

export type Trace = {
  name: string
  driver: string
  lap: Lap & { startMs: number }
  colour: string
  speeds: readonly (number | null)[]
}

type Props = {
  replay: Replay
  clock: Clock
  first: Trace
  second: Trace
  /** The comparison of the two laps, for the sectors and the corners. */
  comparison: Evidence
  /** Hears which part of the lap somebody points at, from 0 to 1. */
  onPoint: (share: number | null) => void
  children: ReactNode
}

const TOP = 26
const BOTTOM = 44
const [SLOWEST, FASTEST] = [50, 350]

/** Speed around the lap, filled with the colour of whoever is faster. */
export function SpeedChart(props: Props) {
  const { replay, clock, first, second, comparison, onPoint, children } = props
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width > 0 && width < SMALL_PX
  const [left, right] = isSmall ? [36, 6] : [46, 16]
  const bottom = height - BOTTOM
  const x = (share: number) => left + share * (width - left - right)
  const y = (kph: number) => bottom - ((kph - SLOWEST) / (FASTEST - SLOWEST)) * (bottom - TOP)
  const { lengthM, corners } = replay.track
  const last = first.speeds.length - 1
  const { shareAt, msAt } = useProgress(replay, first)
  // Thousandths of the lap, so the arrow keys move a few metres at a time.
  const share = useClock(clock, (c) => Math.round(shareAt(c.now()) * 1000)) / 1000
  const pointed = usePointed(
    (at) => {
      const place = (at - left) / (width - left - right)
      return place >= 0 && place <= 1 ? Math.round(place * last) : null
    },
    Math.round(share * last),
  )
  const at = pointed.step === null ? null : pointed.step / last
  useEffect(() => onPoint(at), [onPoint, at])
  const line = (speeds: Trace['speeds']) =>
    speeds
      .map((kph, i) =>
        kph === null ? '' : `${speeds[i - 1] == null ? 'M' : 'L'}${x(i / last)} ${y(kph)}`,
      )
      .join('')
  const cornerX = ({ trackM }: { trackM: number }) => x(trackM / lengthM)
  const named = spaced(corners, cornerX, 20)
  return (
    <section className="timeline laps-timeline" aria-label="Speed around the lap">
      <div className="controls">{children}</div>
      <div className="chart chart-speed" ref={box} {...pointed.handlers}>
        {width > 0 && (
          <>
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={`Speed around the lap for ${first.name} and ${second.name}`}
            >
              {[100, 200, 300].map((kph) => (
                <g key={kph}>
                  <line className="grid" x1={left} x2={width - right} y1={y(kph)} y2={y(kph)} />
                  <text className="tick" x={left - 8} y={y(kph) + 4}>
                    {kph}
                  </text>
                </g>
              ))}
              {first.speeds.map((a, i) => {
                const b = second.speeds[i]
                const [nextA, nextB] = [first.speeds[i + 1], second.speeds[i + 1]]
                if (a == null || b == null || nextA == null || nextB == null) return null
                const [from, to] = [x(i / last), x((i + 1) / last)]
                return (
                  <path
                    // biome-ignore lint/suspicious/noArrayIndexKey: a place on the track is its number
                    key={i}
                    d={`M${from} ${y(a)}L${to} ${y(nextA)}L${to} ${y(nextB)}L${from} ${y(b)}Z`}
                    fill={a + nextA > b + nextB ? first.colour : second.colour}
                  />
                )
              })}
              <path className="speed-line" d={line(second.speeds)} stroke={second.colour} />
              <path className="speed-line" d={line(first.speeds)} stroke={first.colour} />
              <text className="corner corner-row" x={left - 8} y={bottom + 16}>
                Turn
              </text>
              <text className="corner corner-row" x={left - 8} y={bottom + 35}>
                km/h
              </text>
              {named.map((corner) => (
                <text key={corner.label} className="corner" x={cornerX(corner)} y={bottom + 16}>
                  {corner.label}
                </text>
              ))}
              {cornerGains(comparison, first).map(({ corner, isFirst, kph }) => {
                const place = named.find(({ label }) => label === corner)
                if (!place) return null
                const { name, colour } = isFirst ? first : second
                return (
                  <g key={corner} className="corner-gain">
                    <title>{`Turn ${corner}: ${name} ${kph} km/h faster`}</title>
                    <rect
                      x={cornerX(place) - 9}
                      y={bottom + 22}
                      width="18"
                      height="3"
                      fill={colour}
                    />
                    <text x={cornerX(place)} y={bottom + 37}>
                      +{kph}
                    </text>
                  </g>
                )
              })}
            </svg>
            <LapMark {...{ replay, clock, first, x }} height={bottom} />
            <input
              className="scrubber"
              type="range"
              min={0}
              max={1000}
              step={5}
              value={Math.round(share * 1000)}
              aria-label="Place on the lap"
              aria-valuetext={`${Math.round(share * 100)}% of the lap`}
              style={{ left, width: x(1) - left, top: 0, bottom: BOTTOM }}
              onChange={(event) => {
                clock.pause()
                clock.seek(msAt(Number(event.target.value) / 1000))
              }}
            />
            {pointed.step !== null && at !== null && (
              <Reading
                {...{ width }}
                x={x(at)}
                height={bottom}
                title={placeText(corners, at * lengthM)}
                lines={[first, second].map((trace, i) => {
                  const [kph, other] = [trace, i === 0 ? second : first].map(
                    ({ speeds }) => speeds[pointed.step ?? 0] ?? null,
                  )
                  return {
                    key: `${i}`,
                    colour: trace.colour,
                    name: trace.name,
                    value: kph == null ? 'Not known' : `${Math.round(kph)} km/h`,
                    isBest: kph != null && other != null && kph > other,
                  }
                })}
              />
            )}
          </>
        )}
      </div>
      {width > 0 && (
        <Sectors {...{ comparison, first, second, isSmall, x, left }} shareAt={shareAt} />
      )}
    </section>
  )
}

const REACH_M = 70

/** `Turn 5`, or `Between turns 5 and 6`. */
function placeText(corners: Replay['track']['corners'], atM: number): string {
  const near = corners.find(({ trackM }) => Math.abs(trackM - atM) <= REACH_M)
  if (near) return `Turn ${near.label}`
  const before = corners.findLast(({ trackM }) => trackM < atM)
  const after = corners.find(({ trackM }) => trackM > atM)
  if (!before) return `Before turn ${after?.label ?? ''}`
  return after ? `Between turns ${before.label} and ${after.label}` : `After turn ${before.label}`
}

/** Corners where one of the two was clearly faster, from the same calculation the engineer uses. */
function cornerGains({ outcome }: Evidence, first: Trace) {
  return ((outcome.found && outcome.tables.corners) || []).flatMap(({ corner, faster, by }) =>
    corner?.is === 'name' && faster?.is === 'driver-lap' && by?.is === 'speed'
      ? [
          {
            corner: corner.name,
            isFirst: faster.driver === first.driver && faster.lap === first.lap.lap,
            kph: Math.round(by.kph),
          },
        ]
      : [],
  )
}

type Progress = {
  shareAt: (ms: number) => number
  msAt: (share: number) => number
}

/** How far around the first lap is at a moment, from 0 to 1, and when it was at a place. */
function useProgress(replay: Replay, first: Trace): Progress {
  return useMemo(() => {
    const readCar = carsOf(replay)
    const shareAt = (ms: number) => {
      const car = readCar(first.driver, first.lap.startMs + ms)
      const share = car ? car.progressM / replay.track.lengthM - (first.lap.lap - 1) : 0
      return Math.min(1, Math.max(0, share))
    }
    const msAt = (share: number) => {
      // A car only moves forwards, so halving the lap again and again finds the moment.
      let [from, to] = [0, first.lap.timeMs ?? 0]
      while (to - from > 10) {
        const middle = (from + to) / 2
        if (shareAt(middle) < share) from = middle
        else to = middle
      }
      return to
    }
    return { shareAt, msAt }
  }, [replay, first])
}

/** Where the first lap is at the moment, with the time since its start. */
function LapMark(props: {
  replay: Replay
  clock: Clock
  first: Trace
  x: (share: number) => number
  height: number
}) {
  const { replay, clock, first, x, height } = props
  const mark = useRef<HTMLDivElement>(null)
  const { shareAt } = useProgress(replay, first)
  const tenths = useClock(clock, (c) => Math.floor(c.now() / 100))
  useEffect(() => {
    const move = () =>
      mark.current?.style.setProperty(
        'transform',
        `translate(${x(shareAt(clock.now())).toFixed(1)}px, 0)`,
      )
    move()
    return clock.onTick(move)
  }, [clock, shareAt, x])
  return (
    <div ref={mark} className="playhead" style={{ height }} aria-hidden="true">
      <span className="playhead-label">{lapTimeText(tenths * 100).slice(0, -2)}</span>
    </div>
  )
}

/** The official sector times, each as long as the sector is on the chart above. */
function Sectors(props: {
  comparison: Evidence
  first: Trace
  second: Trace
  isSmall: boolean
  shareAt: Progress['shareAt']
  x: (share: number) => number
  left: number
}) {
  const { comparison, first, second, isSmall, shareAt, x, left } = props
  const { outcome } = comparison
  const rows = outcome.found ? (outcome.tables.sectors ?? []) : []
  const [one, two] = first.lap.sectorsMs
  const ends = one === null || two === null ? null : [shareAt(one), shareAt(one + two), 1]
  return (
    <div className="sectors" style={{ paddingLeft: left }}>
      {rows.map(({ faster, by }, i) => {
        const isFirst =
          faster?.is === 'driver-lap' &&
          faster.driver === first.driver &&
          faster.lap === first.lap.lap
        const who = faster ? (isFirst ? first : second) : null
        const ms = by?.is === 'time' ? by.ms : null
        const [mine, other] = [first.lap.sectorsMs[i], second.lap.sectorsMs[i]]
        const width = ends && !isSmall ? x(ends[i] ?? 1) - x(ends[i - 1] ?? 0) - 2 : undefined
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: a sector is its number
            key={i}
            className="sector"
            style={{ borderTopColor: who?.colour, flex: width ? `0 0 ${width}px` : undefined }}
          >
            <b>
              {who && ms !== null
                ? isSmall
                  ? `${who.driver} ${(ms / 1000).toFixed(3)} s`
                  : `${who.name} by ${(ms / 1000).toFixed(3)} s`
                : ms === null
                  ? 'No time'
                  : 'Equal'}
            </b>
            <span className="quiet">
              Sector {i + 1}
              {!isSmall && mine != null && other != null && (
                <>
                  , {(mine / 1000).toFixed(3)} against {(other / 1000).toFixed(3)}
                </>
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

/** Leaves out what would lie on the one before it. */
function spaced<T>(items: readonly T[], xOf: (item: T) => number, apart: number): T[] {
  return items.reduce<T[]>((kept, item) => {
    const before = kept.at(-1)
    if (before === undefined || xOf(item) - xOf(before) >= apart) kept.push(item)
    return kept
  }, [])
}
