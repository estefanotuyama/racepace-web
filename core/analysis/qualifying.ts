import type { Lap, QualifyingSession, Replay } from '../session'
import type { DriverLap } from '../view'
import { type Evidence, evidence, favours, name, type Row, time, type Value } from './evidence'
import { expectAskable, lapsOf } from './laps'

const CORNER_REACH_M = 60
/** Below this the difference is within what four samples a second can show. */
const WORTH_NAMING_KPH = 5

/** Where one qualifying lap beat another. Both can be the same driver's. */
export function compareLaps(
  session: QualifyingSession,
  replay: Replay,
  first: DriverLap,
  second: DriverLap,
): Evidence {
  expectAskable(session, [...new Set([first.driver, second.driver])])
  if (first.driver === second.driver && first.lap === second.lap) {
    throw new Error('A lap cannot be compared with itself')
  }
  const laps = lapsOf(session)
  const [x, y] = [laps(first.driver).get(first.lap), laps(second.driver).get(second.lap)]
  const { year, weekend, session: id } = session
  const common = {
    calculation: 'laps',
    names: [`${first.driver}${first.lap}`, `${second.driver}${second.lap}`],
    view: { page: 'qualifying' as const, year, weekend, session: id, first, second },
  }
  if (x?.timeMs == null || y?.timeMs == null) {
    return evidence({ ...common, outcome: { found: false, reason: 'no-time', values: {} } })
  }
  const [firstLap, secondLap]: [Value, Value] = [
    { is: 'driver-lap', ...first },
    { is: 'driver-lap', ...second },
  ]
  const quicker = (difference: number): Row => {
    const { who, by } = favours(difference, secondLap, firstLap)
    return { faster: who, by: time(by) }
  }
  const corners = cornerDifferences(replay, first, second)
  return evidence({
    ...common,
    outcome: {
      found: true,
      values: quicker(x.timeMs - y.timeMs),
      tables: {
        sectors: sectorDifferences(x, y).map((difference, i) => ({
          sector: name(`${i + 1}`),
          ...(difference === null ? { faster: null, by: null } : quicker(difference)),
        })),
        corners: corners.flatMap(({ corner, kph }) => {
          if (kph === null || Math.abs(kph) < WORTH_NAMING_KPH) return []
          const { who, by } = favours(kph, firstLap, secondLap)
          return [{ corner: name(corner), faster: who, by: { is: 'speed' as const, kph: by } }]
        }),
        cornersWithoutPositions: corners
          .filter(({ kph }) => kph === null)
          .map(({ corner }) => ({ corner: name(corner) })),
      },
    },
  })
}

function sectorDifferences(x: Lap, y: Lap): (number | null)[] {
  return x.sectorsMs.map((sector, i) => {
    const other = y.sectorsMs[i]
    return sector === null || other == null ? null : sector - other
  })
}

type Corner = { corner: string; kph: number | null }

/** How much faster the first lap was at each corner. Null where a car has no positions. */
function cornerDifferences(replay: Replay, first: DriverLap, second: DriverLap): Corner[] {
  const [x, y] = [samples(replay, first.driver), samples(replay, second.driver)]
  return replay.track.corners.map(({ label, trackM }) => {
    const slowest = (runs: Sample[][], lap: number) =>
      slowestBetween(runs, (lap - 1) * replay.track.lengthM + trackM)
    const [a, b] = [slowest(x, first.lap), slowest(y, second.lap)]
    return { corner: label, kph: a === null || b === null ? null : a - b }
  })
}

type Sample = { progressM: number; kph: number }

/** A car's runs, with the stored changes added back up. */
function samples(replay: Replay, driver: string): Sample[][] {
  const runs = replay.cars.find((car) => car.driver === driver)?.runs ?? []
  return runs.map((run) => {
    let [progressM, kph] = [0, 0]
    return run.progressM.map((step, i) => {
      progressM += step
      kph += run.speedKph[i] ?? 0
      return { progressM, kph }
    })
  })
}

/** The lowest speed around a corner, or null unless one run covers all of it. */
function slowestBetween(runs: Sample[][], cornerM: number): number | null {
  const [from, to] = [cornerM - CORNER_REACH_M, cornerM + CORNER_REACH_M]
  const run = runs.find(
    (r) => r.some((s) => s.progressM <= from) && r.some((s) => s.progressM >= to),
  )
  const speeds =
    run?.filter((s) => s.progressM >= from && s.progressM <= to).map((s) => s.kph) ?? []
  return speeds.length ? Math.min(...speeds) : null
}
