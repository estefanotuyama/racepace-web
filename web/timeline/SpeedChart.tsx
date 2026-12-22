import type { Evidence } from '@racepace/core/analysis'
import type { Lap, Replay } from '@racepace/core/session'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { type Clock, type Progress, progressOf, useClock } from '../playback'
import { lapTimeText, useMedia, useSize } from '../ui'
import { type Columns, Guide, Mark, Reading, type ReadingLine } from './Reading'
import { type SectorLap, Sectors } from './Sectors'
import { SMALL_PX } from './scale'
import { usePointed } from './usePointed'

export type Trace = SectorLap & {
  driver: string
  lap: Lap & { startMs: number }
  speeds: readonly (number | null)[]
}

type Props = {
  replay: Replay
  clock: Clock
  first: Trace
  second: Trace
  /** The comparison of the two laps, for the sectors and the corners. */
  comparison: Evidence
  /** One of the two is still to be chosen. */
  isWaiting: boolean
  /** Hears which part of the lap somebody points at, from 0 to 1. */
  onPoint: (share: number | null) => void
  children: ReactNode
}

const TOP = 26
const BOTTOM = 44
const [SLOWEST, FASTEST] = [50, 350]
/** Wide enough for `Between turns 10 and 11`. */
const COLUMNS: Columns = { place: 184, named: 200, coded: 146, beside: 350, rows: 1 }

/** Speed around the lap, filled with the colour of whoever is faster. */
export function SpeedChart(props: Props) {
  const { replay, clock, first, second, comparison, isWaiting, onPoint, children } = props
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width > 0 && width < SMALL_PX
  const [left, right] = isSmall ? [36, 6] : [46, 16]
  const bottom = height - BOTTOM
  const x = (share: number) => left + share * (width - left - right)
  const y = (kph: number) => bottom - ((kph - SLOWEST) / (FASTEST - SLOWEST)) * (bottom - TOP)
  const { lengthM, corners } = replay.track
  const last = first.speeds.length - 1
  const { shareAt, msAt } = useMemo(() => progressOf(replay, first.lap), [replay, first])
  const step = useClock(clock, (c) => Math.round(shareAt(c.now()) * last))
  const pointed = usePointed((at) => {
    const place = (at - left) / (width - left - right)
    return place >= 0 && place <= 1 ? Math.round(place * last) : null
  })
  const isMoving = useClock(clock, (c) => c.isPlaying())
  const read = pointed.step ?? step
  // Both speeds at the playhead are already under the map, except on a phone.
  const isPhone = useMedia('(max-width: 759px)')
  const hasValues = pointed.step !== null || isPhone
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
    <section
      className="timeline laps-timeline"
      aria-label="Speed around the lap"
      data-waiting={isWaiting || undefined}
    >
      <div className="controls">{children}</div>
      <Reading
        {...{ width, left, isSmall, isMoving }}
        columns={COLUMNS}
        place={placeText(corners, (read / last) * lengthM)}
        note={hasValues ? undefined : 'Point at the chart to read both speeds'}
        lines={hasValues ? speedsAt(read, first, second) : []}
      />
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
              {pointed.step !== null &&
                [second, first].map(({ speeds, colour }, i) => {
                  const kph = speeds[pointed.step ?? 0]
                  if (kph == null || at === null) return null
                  return (
                    <Mark key={i === 0 ? 'second' : 'first'} x={x(at)} y={y(kph)} {...{ colour }} />
                  )
                })}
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
            <LapMark {...{ clock, shareAt, x }} height={bottom} />
            <input
              className="scrubber"
              type="range"
              min={0}
              max={last}
              value={step}
              aria-label="Place on the lap"
              aria-valuetext={`${Math.round((step / last) * 100)}% of the lap`}
              style={{ left, width: x(1) - left, top: 0, bottom: BOTTOM }}
              onChange={(event) => {
                clock.pause()
                clock.seek(msAt(Number(event.target.value) / last))
              }}
            />
            {at !== null && (
              <Guide x={x(at)} {...{ width }} height={bottom}>
                {placeText(corners, at * lengthM)}
              </Guide>
            )}
          </>
        )}
      </div>
      {width > 0 && (
        <Sectors
          {...{ comparison, first, second, isSmall, left }}
          widths={isSmall ? null : sectorWidths(first.lap, shareAt, x)}
        />
      )}
    </section>
  )
}

/** How fast both cars were at one place, with the faster one marked. */
function speedsAt(place: number, first: Trace, second: Trace): ReadingLine[] {
  const [a, b] = [first, second].map(({ speeds }) => {
    const kph = speeds[place]
    return kph == null ? null : Math.round(kph)
  })
  const line = ({ driver, name, colour }: Trace, kph?: number | null, other?: number | null) => ({
    colour,
    name,
    code: driver,
    value: kph == null ? 'Not known' : `${kph} km/h`,
    isBest: kph != null && other != null && kph > other,
  })
  return [
    { key: 'first', ...line(first, a, b) },
    { key: 'second', ...line(second, b, a) },
  ]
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

/** Where the first lap is at the moment, with the time since its start. */
function LapMark(props: {
  clock: Clock
  shareAt: Progress['shareAt']
  x: (share: number) => number
  height: number
}) {
  const { clock, shareAt, x, height } = props
  const mark = useRef<HTMLDivElement>(null)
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

/** Each sector is as long as it is on the chart. */
function sectorWidths(
  { sectorsMs: [one, two] }: Lap,
  shareAt: Progress['shareAt'],
  x: (share: number) => number,
): number[] | null {
  if (one === null || two === null) return null
  const ends = [0, shareAt(one), shareAt(one + two), 1].map(x)
  return ends.slice(1).map((end, i) => end - (ends[i] ?? 0) - 2)
}

/** Leaves out what would lie on the one before it. */
function spaced<T>(items: readonly T[], xOf: (item: T) => number, apart: number): T[] {
  return items.reduce<T[]>((kept, item) => {
    const before = kept.at(-1)
    if (before === undefined || xOf(item) - xOf(before) >= apart) kept.push(item)
    return kept
  }, [])
}
