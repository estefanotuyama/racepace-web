import type { Lap, PracticeSession, QualifyingSession, Session } from '../session'
import type { View } from '../view'
import {
  count,
  driver,
  type Evidence,
  evidence,
  lap as lapValue,
  name,
  orNull,
  place,
  points,
  type Row,
  time,
} from './evidence'
import { expectAskable, type LapsOf, lapsOf, pairOf, raceView } from './laps'

/** What the official result says, with stops and tyres. */
export function getFacts(session: Session, drivers: readonly [string, ...string[]]): Evidence {
  expectAskable(session, drivers)
  const laps = lapsOf(session)
  const tables: Record<string, Row[]> = { result: resultRows(session, laps, drivers) }
  if (session.kind === 'race' || session.kind === 'sprint') {
    tables.stops = drivers.flatMap((who) =>
      stopLaps(laps, who).map((lap) => ({ driver: driver(who), lap: lapValue(lap) })),
    )
    tables.tyres = drivers.flatMap((who) =>
      tyreSets(session, who).map(({ tyre }) => ({ driver: driver(who), tyre: name(tyre) })),
    )
  }
  return evidence({
    calculation: 'facts',
    names: drivers,
    view: viewOf(session, drivers),
    outcome: { found: true, values: wonBy(session), tables },
  })
}

/**
 * How much slower a driver's best lap was than that of the first in the result. In qualifying only
 * laps from Q3 are compared, because the track changes between the parts.
 */
export function behindFirst(
  session: QualifyingSession | PracticeSession,
  driver: string,
): number | null {
  const timeOf = (row: (typeof session.result)[number] | undefined) =>
    row && 'bestMs' in row ? row.bestMs : (row?.segmentsMs[2] ?? null)
  const first = timeOf(session.result[0])
  const own = timeOf(session.result.find((row) => row.driver === driver))
  return first === null || own === null ? null : own - first
}

/** The margin of the win, and whose it is, whoever was asked about. */
function wonBy(session: Session): Row {
  if (session.kind !== 'race' && session.kind !== 'sprint') return {}
  const [winner, runnerUp] = [1, 2].map((n) => session.result.find((row) => row.position === n))
  return {
    winner: orNull(winner?.driver, driver),
    runnerUp: orNull(runnerUp?.driver, driver),
    wonBy: orNull(runnerUp?.gapMs, time),
  }
}

function resultRows(session: Session, laps: LapsOf, drivers: readonly string[]): Row[] {
  switch (session.kind) {
    case 'race':
    case 'sprint':
      return session.result
        .filter((row) => drivers.includes(row.driver))
        .map((row) => ({
          driver: driver(row.driver),
          place: place(row.position),
          grid: orNull(row.grid, place),
          laps: count(row.lapsCompleted),
          outcome: name(row.outcome),
          // The winner has no gap to himself. A zero here reads as a dead heat.
          gapToWinner: row.position === 1 ? null : orNull(row.gapMs, time),
          roadGapToWinner: row.position === 1 ? null : orNull(row.roadGapMs, time),
          penalty: orNull(row.penaltyMs, time),
          points: points(row.points),
          stops: count(stopLaps(laps, row.driver).length),
        }))
    case 'qualifying':
    case 'sprint-qualifying':
      return session.result
        .filter((row) => drivers.includes(row.driver))
        .map((row) => ({
          driver: driver(row.driver),
          place: place(row.position),
          q1: orNull(row.segmentsMs[0], time),
          q2: orNull(row.segmentsMs[1], time),
          q3: orNull(row.segmentsMs[2], time),
        }))
    case 'practice':
      return session.result
        .filter((row) => drivers.includes(row.driver))
        .map((row) => ({
          driver: driver(row.driver),
          place: place(row.position),
          best: orNull(row.bestMs, time),
        }))
  }
}

/** Laps a driver ended in the pits for another set of tyres. Not under a red flag. */
export function stopLaps(laps: LapsOf, who: string): number[] {
  return [...laps(who).values()]
    .filter((lap) => {
      const next = laps(who).get(lap.lap + 1)
      if (lap.pitInMs === null || !next || lap.track?.includes('red')) return false
      // A set gets one lap older each lap. Coming out of the pits, an unknown age is a new set.
      const older = lap.tyreAgeLaps !== null && next.tyreAgeLaps === lap.tyreAgeLaps + 1
      return !(older && next.tyre === lap.tyre)
    })
    .map((lap) => lap.lap)
}

/** The laps a driver did on one set of tyres, both included. */
export type TyreSet = { from: number; to: number; tyre: NonNullable<Lap['tyre']> }

/** Every set a driver used, in order. A lap without a known compound belongs to the set before it. */
export function tyreSets(session: Session, driver: string): TyreSet[] {
  const laps = [...lapsOf(session)(driver).values()].sort((x, y) => x.lap - y.lap)
  const known = laps.filter((lap) => lap.tyre !== null)
  const starts = known.flatMap((lap, i) => {
    const before = known[i - 1]
    const isNew = !before || isAnotherSet(before, lap)
    return lap.tyre !== null && isNew ? [{ from: lap.lap, tyre: lap.tyre }] : []
  })
  const [first, last] = [laps[0], laps.at(-1)]
  if (!first || !last) return []
  return starts.map(({ from, tyre }, i) => ({
    from: i === 0 ? first.lap : from,
    to: (starts[i + 1]?.from ?? last.lap + 1) - 1,
    tyre,
  }))
}

function isAnotherSet(before: Lap, lap: Lap): boolean {
  if (before.tyre !== lap.tyre) return true
  if (before.tyreAgeLaps === null || lap.tyreAgeLaps === null) return false
  return lap.tyreAgeLaps - before.tyreAgeLaps !== lap.lap - before.lap
}

function viewOf(session: Session, drivers: readonly string[]): View {
  const { year, weekend } = session
  switch (session.kind) {
    case 'race':
    case 'sprint':
      return raceView(session, drivers, { tab: 'result' })
    case 'qualifying':
    case 'sprint-qualifying': {
      const [first, second] = lapsThatCounted(session, pairOf(session, drivers))
      return { page: 'qualifying', year, weekend, session: session.session, first, second }
    }
    case 'practice':
      return {
        page: 'practice',
        year,
        weekend,
        session: session.session,
        drivers: [...drivers],
      }
  }
}

/** Each driver's best lap in the last segment both set a time in, so like is set against like. */
function lapsThatCounted(session: QualifyingSession, [a, b]: [string, string]) {
  const timed = (who: string) => ([3, 2, 1] as const).filter((n) => lapThatSet(session, who, n))
  const shared = timed(a).find((segment) => timed(b).includes(segment))
  const lapOf = (who: string) => {
    const segment = shared ?? timed(who)[0]
    return { driver: who, lap: segment ? lapThatSet(session, who, segment) : null }
  }
  return [lapOf(a), lapOf(b)] as const
}

/** The lap of a driver's official time in Q1, Q2 or Q3. Null when there is none. */
export function lapThatSet(
  session: QualifyingSession,
  who: string,
  segment: 1 | 2 | 3,
): number | null {
  const best = session.result.find((row) => row.driver === who)?.segmentsMs[segment - 1] ?? null
  const lap = session.laps.find(
    (row) => row.driver === who && row.segment === segment && row.timeMs === best,
  )
  return best === null ? null : (lap?.lap ?? null)
}
