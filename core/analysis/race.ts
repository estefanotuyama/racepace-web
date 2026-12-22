import { type Rule, redFlagsIn, trafficIn, whyNotClean, whyNotComparable } from '../rules'
import type { Lap, RaceSession } from '../session'
import type { LapRange } from '../view'
import { lapNumbers, lapsOf, leadMs, median } from './laps'
import { FEWEST_LAPS } from './pace'

/**
 * The gap at the end of every lap, from 0 before the start. Positive means `a` is ahead. Null
 * where the clock is unknown, after either has stopped, and while the race was stopped.
 */
export function gapByLap(session: RaceSession, a: string, b: string): (number | null)[] {
  const laps = lapsOf(session)
  const stopped = (who: string, lap: number) => laps(who).get(lap)?.track?.includes('red')
  const after = (lap: number) =>
    stopped(a, lap) || stopped(b, lap) ? null : leadMs(laps, a, b, lap)
  return [0, ...lapNumbers([1, session.lapsPlanned]).map(after)]
}

export type OrderRow = {
  driver: string
  isOut: boolean
  /** Null for a car that is out, or whose place nobody recorded. */
  place: number | null
  /** Behind the leader at the end of this lap. Null when it cannot be said. */
  gapMs: number | null
  /** Laps short of this one, for a car that took the flag without driving it. Otherwise 0. */
  lapsDown: number
  tyre: Lap['tyre']
}

/** Who was where at the end of a lap, with the cars that were out at the bottom. */
export function orderAfterLap(session: RaceSession, lap: number): OrderRow[] {
  const laps = lapsOf(session)
  const rowOf = (driver: string) => laps(driver).get(lap)
  const wasStopped = (row: Lap) => row.track?.includes('red') ?? false
  const completed = session.result.filter((row) => row.lapsCompleted >= lap)
  const leader = completed.map((row) => rowOf(row.driver)).find((row) => row?.position === 1)
  const gapOf = (row: Lap | undefined) =>
    !leader || !row || leader.endMs === null || row.endMs === null || wasStopped(leader)
      ? null
      : wasStopped(row)
        ? null
        : row.endMs - leader.endMs
  const short = session.result.filter((row) => row.lapsCompleted < lap)
  return [
    ...completed
      .map(({ driver }) => {
        const row = rowOf(driver)
        const place = row?.position ?? null
        return {
          driver,
          isOut: false,
          place,
          gapMs: gapOf(row),
          lapsDown: 0,
          tyre: row?.tyre ?? null,
        }
      })
      .sort((x, y) => (x.place ?? Number.MAX_VALUE) - (y.place ?? Number.MAX_VALUE)),
    ...short
      .filter((row) => row.outcome === 'finished')
      .map((row) => ({
        driver: row.driver,
        isOut: false,
        place: row.position,
        gapMs: null,
        lapsDown: lap - row.lapsCompleted,
        tyre: laps(row.driver).get(row.lapsCompleted)?.tyre ?? null,
      })),
    ...short
      .filter((row) => row.outcome !== 'finished')
      .map(({ driver }) => ({
        driver,
        isOut: true,
        place: null,
        gapMs: null,
        lapsDown: 0,
        tyre: null,
      })),
  ]
}

/** How many laps fewer than the winner a driver did, by the official result. */
export function lapsBehindWinner(session: RaceSession, driver: string): number {
  const lapsOfRow = (row: RaceSession['result'][number] | undefined) => {
    if (!row) throw new Error(`${driver} or the winner is not in the result`)
    return row.lapsCompleted
  }
  return (
    lapsOfRow(session.result.find((row) => row.position === 1)) -
    lapsOfRow(session.result.find((row) => row.driver === driver))
  )
}

export type PaceRow = {
  driver: string
  medianMs: number
  /** Slower than the fastest by this much. */
  behindMs: number
  laps: number
}

/** Each driver's typical lap: the median of their own laps that count, fastest first. */
export function typicalPace(
  session: RaceSession,
  range: LapRange | null,
  rules: readonly Rule[],
): PaceRow[] {
  const laps = lapsOf(session)
  const inRedFlag = redFlagsIn(session)
  const surroundings = { inRedFlag, traffic: trafficIn(session) }
  // Everyone is on their own tyres here, so only the rule about traffic can apply.
  const alone = rules.filter((rule) => rule === 'clear-air')
  const rows = session.entries
    .flatMap(({ driver }) => {
      const times = lapNumbers(range ?? [1, session.lapsPlanned]).flatMap((number) => {
        const lap = laps(driver).get(number)
        const counts =
          whyNotClean(lap, inRedFlag) === null &&
          whyNotComparable(lap, lap, alone, surroundings) === null
        return counts && lap?.timeMs != null ? [lap.timeMs] : []
      })
      return times.length < FEWEST_LAPS
        ? []
        : [{ driver, medianMs: median(times), laps: times.length }]
    })
    .sort((x, y) => x.medianMs - y.medianMs || (x.driver < y.driver ? -1 : 1))
  return rows.map((row) => ({ ...row, behindMs: row.medianMs - (rows[0]?.medianMs ?? 0) }))
}

/** The lap the leader is on at a moment. */
export function lapAt(session: RaceSession, atMs: number): number {
  const done = session.laps.filter((lap) => lap.endMs !== null && lap.endMs <= atMs)
  return Math.min(session.lapsPlanned, Math.max(0, ...done.map((lap) => lap.lap)) + 1)
}

/** When the first car ended a lap. Null when no clock says so. */
export function endOfLapMs(session: RaceSession, lap: number): number | null {
  const ends = session.laps.flatMap((row) =>
    row.lap === lap && row.endMs !== null ? row.endMs : [],
  )
  return ends.length ? Math.min(...ends) : null
}

/**
 * The lap from which the winner was first until the end. 1 when nobody else ever led, and null when
 * it cannot be said, such as after a win that was only decided by a penalty.
 */
export function ledToTheEndFrom(session: RaceSession): number | null {
  const winner = session.result.find((row) => row.position === 1)
  if (!winner) return null
  const laps = lapsOf(session)(winner.driver)
  for (let lap = winner.lapsCompleted; lap >= 1; lap--) {
    const place = laps.get(lap)?.position ?? null
    if (place === 1) continue
    return place === null || lap === winner.lapsCompleted ? null : lap + 1
  }
  return 1
}
