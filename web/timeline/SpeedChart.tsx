import type { Evidence } from '@racepace/core/analysis'
import type { Lap, Replay } from '@racepace/core/session'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { type Clock, carsOf, useClock } from '../playback'
import { lapTimeText, useWidth } from '../ui'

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
  /** The comparison of the two laps, for the sectors. */
  comparison: Evidence
  children: ReactNode
}

const TOP = 26
const BOTTOM = 24
const [SLOWEST, FASTEST] = [50, 350]

/** Speed around the lap, filled with the colour of whoever is faster. */
export function SpeedChart({ replay, clock, first, second, comparison, children }: Props) {
  const [box, width] = useWidth<HTMLDivElement>()
  const isSmall = width > 0 && width < 700
  const height = isSmall ? 170 : 200
  const [left, right] = isSmall ? [36, 6] : [46, 16]
  const bottom = height - BOTTOM
  const x = (share: number) => left + share * (width - left - right)
  const y = (kph: number) => bottom - ((kph - SLOWEST) / (FASTEST - SLOWEST)) * (bottom - TOP)
  const { lengthM, corners } = replay.track
  const last = first.speeds.length - 1
  const line = (speeds: Trace['speeds']) =>
    speeds
      .map((kph, i) =>
        kph === null ? '' : `${speeds[i - 1] == null ? 'M' : 'L'}${x(i / last)} ${y(kph)}`,
      )
      .join('')
  return (
    <section className="timeline" aria-label="Speed around the lap">
      <div className="controls">{children}</div>
      <div className="chart" ref={box}>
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
              <text className="corner" x={left} y={height - 7}>
                {isSmall ? '' : 'Turn'}
              </text>
              {spaced(corners, (corner) => x(corner.trackM / lengthM), 22).map((corner) => (
                <text
                  key={corner.label}
                  className="corner"
                  x={x(corner.trackM / lengthM)}
                  y={height - 7}
                >
                  {corner.label}
                </text>
              ))}
            </svg>
            <LapMark {...{ replay, clock, first, x, height }} />
            <Scrubber {...{ clock }} endMs={first.lap.timeMs ?? 0} left={left} right={right} />
          </>
        )}
      </div>
      {width > 0 && <Sectors {...{ comparison, first, second, isSmall }} />}
    </section>
  )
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
  const readCar = useMemo(() => carsOf(replay), [replay])
  const tenths = useClock(clock, (c) => Math.floor(c.now() / 100))
  const { lengthM } = replay.track
  useEffect(() => {
    const move = () => {
      const car = readCar(first.driver, first.lap.startMs + clock.now())
      const share = car ? car.progressM / lengthM - (first.lap.lap - 1) : 0
      const place = x(Math.min(1, Math.max(0, share)))
      mark.current?.style.setProperty('transform', `translate(${place.toFixed(1)}px, 0)`)
    }
    move()
    return clock.onTick(move)
  }, [clock, readCar, first, lengthM, x])
  return (
    <div ref={mark} className="playhead" style={{ height: height - 20 }} aria-hidden="true">
      <span className="playhead-label">{lapTimeText(tenths * 100).slice(0, -2)}</span>
    </div>
  )
}

function Scrubber(props: { clock: Clock; endMs: number; left: number; right: number }) {
  const { clock, endMs, left, right } = props
  const seconds = useClock(clock, (c) => Math.round(c.now() / 1000))
  return (
    <input
      className="scrubber"
      type="range"
      min={0}
      max={Math.floor(endMs / 1000)}
      value={seconds}
      aria-label="Seconds into the lap"
      style={{ left, right, top: 0, bottom: BOTTOM }}
      onChange={(event) => {
        clock.pause()
        clock.seek(Number(event.target.value) * 1000)
      }}
    />
  )
}

function Sectors(props: { comparison: Evidence; first: Trace; second: Trace; isSmall: boolean }) {
  const { comparison, first, second, isSmall } = props
  const { outcome } = comparison
  const rows = outcome.found ? (outcome.tables.sectors ?? []) : []
  return (
    <div className="sectors">
      {rows.map(({ faster, by }, i) => {
        const isFirst =
          faster?.is === 'driver-lap' &&
          faster.driver === first.driver &&
          faster.lap === first.lap.lap
        const who = faster ? (isFirst ? first : second) : null
        const ms = by?.is === 'time' ? by.ms : null
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a sector is its number
          <div key={i} className="sector" style={{ borderTopColor: who?.colour }}>
            <b>
              {who && ms !== null
                ? `${isSmall ? who.driver : who.name} ${(ms / 1000).toFixed(3)} s`
                : ms === null
                  ? 'No time'
                  : 'Equal'}
            </b>
            <span className="quiet">Sector {i + 1}</span>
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
