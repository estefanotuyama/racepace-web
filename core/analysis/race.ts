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
  /** Null once the car is out. */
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
  const running = session.laps
    .flatMap((row) =>
      row.lap === lap && row.position !== null && row.endMs !== null
        ? [{ ...row, place: row.position, endMs: row.endMs }]
        : [],
    )
    .sort((x, y) => x.place - y.place)
  const [leader] = running
  const wasStopped = (row: Lap) => row.track?.includes('red') ?? false
  const drove = new Set(running.map((row) => row.driver))
  const rest = session.result.filter((row) => !drove.has(row.driver))
  return [
    ...running.map((row) => ({
      driver: row.driver,
      place: row.place,
      gapMs: !leader || wasStopped(row) || wasStopped(leader) ? null : row.endMs - leader.endMs,
      lapsDown: 0,
      tyre: row.tyre,
    })),
    ...rest
      .filter((row) => row.outcome === 'finished')
      .map((row) => ({
        driver: row.driver,
        place: row.position,
        gapMs: null,
        lapsDown: lap - row.lapsCompleted,
        tyre: laps(row.driver).get(row.lapsCompleted)?.tyre ?? null,
      })),
    ...rest
      .filter((row) => row.outcome !== 'finished')
      .map(({ driver }) => ({ driver, place: null, gapMs: null, lapsDown: 0, tyre: null })),
  ]
}

export type PaceRow = { driver: string; medianMs: number; laps: number }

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
  return session.entries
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

/** The lap from which the winner was first until the end. 1 when nobody else ever led. */
export function ledToTheEndFrom(session: RaceSession): number {
  const winner = session.result.find((row) => row.position === 1)?.driver
  const behind = session.laps.filter((row) => row.driver === winner && (row.position ?? 1) > 1)
  return Math.min(session.lapsPlanned, Math.max(0, ...behind.map((row) => row.lap)) + 1)
}
