import type { Lap, QualifyingSession, Replay } from '../session'
import type { DriverLap } from '../view'
import { type Evidence, evidence, favours, name, type Row, time, type Value } from './evidence'
import { expectAskable, lapsOf } from './laps'

const CORNER_REACH_M = 60
/** Enough to reach over the finish line at both ends of a lap. */
const AROUND_MS = 5_000
/** Below this the difference is within what four samples a second can show. */
export const WORTH_NAMING_KPH = 5

/** Where one qualifying lap beat another. Both can be the same driver's. */
export function compareLaps(
  session: QualifyingSession,
  /** Null without a recording of the cars. Then there are sectors, and nothing about corners. */
  replay: Replay | null,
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
  const corners = replay ? cornerDifferences(replay, x, y) : []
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
function cornerDifferences(replay: Replay, first: Lap, second: Lap): Corner[] {
  const [x, y] = [samplesOf(replay, first), samplesOf(replay, second)]
  return replay.track.corners.map(({ label, trackM }) => {
    const slowest = (runs: Sample[][], lap: number) =>
      slowestBetween(runs, (lap - 1) * replay.track.lengthM + trackM)
    const [a, b] = [slowest(x, first.lap), slowest(y, second.lap)]
    return { corner: label, kph: a === null || b === null ? null : a - b }
  })
}

type Sample = { progressM: number; kph: number }

/**
 * What a car did around one lap, with the stored changes added back up. A car also passes the
 * finish line in the pit lane, so what it did at other times does not belong to the lap.
 */
function samplesOf(replay: Replay, { driver, startMs, endMs }: Lap): Sample[][] {
  if (startMs === null || endMs === null) return []
  const runs = replay.cars.find((car) => car.driver === driver)?.runs ?? []
  return runs.map((run) => {
    let [progressM, kph] = [0, 0]
    return run.progressM.flatMap((step, i) => {
      progressM += step
      kph += run.speedKph[i] ?? 0
      const atMs = replay.startMs + ((run.startFrame + i) / replay.framesPerSecond) * 1000
      const isDuringLap = atMs >= startMs - AROUND_MS && atMs <= endMs + AROUND_MS
      return isDuringLap ? [{ progressM, kph }] : []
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

/**
 * The speed at evenly spaced places around a lap, from the finish line on, between the two nearest
 * stored values. Null where the car has no unbroken run.
 */
export function speedAround(replay: Replay, lap: Lap, places: number): (number | null)[] {
  const runs = samplesOf(replay, lap)
  const { lengthM } = replay.track
  return Array.from({ length: places }, (_, i) => {
    const atM = (lap.lap - 1 + i / (places - 1)) * lengthM
    for (const run of runs) {
      const next = run.findIndex((sample) => sample.progressM >= atM)
      const [before, after] = [run[next - 1], run[next]]
      if (!before || !after) continue
      const share = (atM - before.progressM) / (after.progressM - before.progressM || 1)
      return before.kph + (after.kph - before.kph) * share
    }
    return null
  })
}

export type PartRow = { driver: string; timeMs: number }

/** The order of Q1, Q2 or Q3 by its own times, fastest first. */
export function orderInPart(session: QualifyingSession, part: 1 | 2 | 3): PartRow[] {
  return session.result
    .flatMap(({ driver, segmentsMs }) => {
      const timeMs = segmentsMs[part - 1] ?? null
      return timeMs === null ? [] : [{ driver, timeMs }]
    })
    .sort((x, y) => x.timeMs - y.timeMs)
}

/** Cars that go on to Q3, and to Q2 with the 20 cars of a season until 2025 and the 22 since. */
const PLACES_IN_Q3 = 10
const placesInQ2 = (year: number) => (year >= 2026 ? 16 : 15)

/**
 * The last part a driver took part in. The places in a part belong first to whoever drove in it,
 * and then to the best of the result: some go on and do not drive, and whoever loses every time
 * afterwards is placed last.
 */
export function partReached(session: QualifyingSession, driver: string): 1 | 2 | 3 {
  if (tookPart(session, 3, PLACES_IN_Q3).has(driver)) return 3
  return tookPart(session, 2, placesInQ2(session.year)).has(driver) ? 2 : 1
}

function tookPart(session: QualifyingSession, part: 2 | 3, places: number): Set<string> {
  const drove = session.laps.flatMap((lap) => ((lap.segment ?? 0) >= part ? [lap.driver] : []))
  const byPlace = [...session.result].sort((x, y) => x.position - y.position)
  return new Set([...new Set([...drove, ...byPlace.map((row) => row.driver)])].slice(0, places))
}
