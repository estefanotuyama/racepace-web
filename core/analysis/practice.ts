import type { Lap, PracticeSession } from '../session'
import {
  count,
  driver,
  type Evidence,
  evidence,
  lap as lapValue,
  name,
  orNull,
  time,
} from './evidence'
import { expectAskable, inARow, median } from './laps'

const FEWEST_LAPS = 6
/** Slower than this against the best lap of the stint is a lap taken easy. */
const SLOWEST_SHARE = 1.035

export type SteadyRun = {
  driver: string
  tyre: Lap['tyre']
  medianMs: number
  /** In a row, without a gap. */
  laps: readonly { lap: number; ms: number }[]
}

/** Runs of steady laps in a row on one set of tyres, fastest first. */
export function steadyRuns(
  session: PracticeSession,
  /** Null for everyone. */
  drivers: readonly [string, ...string[]] | null,
): SteadyRun[] {
  expectAskable(session, drivers ?? [])
  const stints = new Map<string, Lap[]>()
  for (const lap of session.laps) {
    if (drivers && !drivers.includes(lap.driver)) continue
    const key = `${lap.driver} ${lap.stint}`
    stints.set(key, [...(stints.get(key) ?? []), lap])
  }
  return [...stints.values()]
    .flatMap(runsIn)
    .sort(
      (x, y) =>
        x.medianMs - y.medianMs ||
        (x.driver < y.driver ? -1 : x.driver > y.driver ? 1 : firstLap(x) - firstLap(y)),
    )
}

const firstLap = (run: SteadyRun) => run.laps[0]?.lap ?? 0

/** Race practice, as evidence. */
export function longRuns(
  session: PracticeSession,
  /** Null for everyone. */
  drivers: readonly [string, ...string[]] | null,
): Evidence {
  const runs = steadyRuns(session, drivers)
  const { year, weekend, session: id } = session
  return evidence({
    calculation: 'long-runs',
    names: drivers ?? [],
    view: { page: 'practice', year, weekend, session: id, drivers: [...(drivers ?? [])] },
    outcome: {
      found: true,
      values: { unknown: name('fuel') },
      tables: {
        runs: runs.map((run) => ({
          driver: driver(run.driver),
          tyre: orNull(run.tyre, name),
          from: orNull(run.laps[0]?.lap, lapValue),
          laps: count(run.laps.length),
          median: time(run.medianMs),
        })),
      },
    },
  })
}

function runsIn(stint: readonly Lap[]): SteadyRun[] {
  const timed = stint.flatMap((lap) => {
    const green = lap.track?.length === 1 && lap.track[0] === 'green'
    const free = lap.pitInMs === null && lap.pitOutMs === null
    return green && free && lap.timeMs !== null ? [{ lap, ms: lap.timeMs }] : []
  })
  const best = Math.min(...timed.map(({ ms }) => ms))
  const steady = timed.filter(({ ms }) => ms <= best * SLOWEST_SHARE)
  return inARow(steady, ({ lap }) => lap.lap).flatMap((run) => {
    const [first] = run
    if (!first || run.length < FEWEST_LAPS) return []
    return [
      {
        driver: first.lap.driver,
        tyre: first.lap.tyre,
        medianMs: median(run.map(({ ms }) => ms)),
        laps: run.map(({ lap, ms }) => ({ lap: lap.lap, ms })),
      },
    ]
  })
}
