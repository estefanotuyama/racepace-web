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
import { expectAskable, median } from './laps'

const FEWEST_LAPS = 6
/** Slower than this against the best lap of the run is a lap taken easy. */
const SLOWEST_SHARE = 1.035

/** Race practice: runs of steady laps on one set of tyres, fastest first. */
export function longRuns(
  session: PracticeSession,
  /** Null for everyone. */
  drivers: readonly [string, ...string[]] | null,
): Evidence {
  expectAskable(session, drivers ?? [])
  const stints = new Map<string, Lap[]>()
  for (const lap of session.laps) {
    if (drivers && !drivers.includes(lap.driver)) continue
    const key = `${lap.driver} ${lap.stint}`
    stints.set(key, [...(stints.get(key) ?? []), lap])
  }
  const runs = [...stints.values()]
    .flatMap((laps) => steadyRun(laps))
    .sort((x, y) => x.medianMs - y.medianMs || (x.driver < y.driver ? -1 : 1))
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
          from: lapValue(run.from),
          laps: count(run.laps),
          median: time(run.medianMs),
        })),
      },
    },
  })
}

function steadyRun(stint: Lap[]) {
  const timed = stint.flatMap((lap) => {
    const green = lap.track?.length === 1 && lap.track[0] === 'green'
    const free = lap.pitInMs === null && lap.pitOutMs === null
    return green && free && lap.timeMs !== null ? [{ lap, ms: lap.timeMs }] : []
  })
  const best = Math.min(...timed.map(({ ms }) => ms))
  const steady = timed.filter(({ ms }) => ms <= best * SLOWEST_SHARE)
  const first = steady[0]
  if (!first || steady.length < FEWEST_LAPS) return []
  return [
    {
      driver: first.lap.driver,
      tyre: first.lap.tyre,
      from: first.lap.lap,
      laps: steady.length,
      medianMs: median(steady.map(({ ms }) => ms)),
    },
  ]
}
