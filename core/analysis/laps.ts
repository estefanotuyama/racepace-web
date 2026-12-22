import type { Lap, RaceSession, Session } from '../session'
import type { LapRange, View } from '../view'

export type LapsOf = (driver: string) => ReadonlyMap<number, Lap>

/** Tools and buttons only offer what exists, so anything else is a mistake in our code. */
export function expectAskable(
  session: Session,
  drivers: readonly string[],
  laps?: LapRange | null,
) {
  const entered = new Set(session.entries.map((entry) => entry.driver))
  const stranger = drivers.find((driver) => !entered.has(driver))
  if (stranger) throw new Error(`${stranger} is not in this session`)
  if (new Set(drivers).size < drivers.length) throw new Error(`${drivers} names someone twice`)
  if (laps && laps[0] < 1) throw new Error(`There is no lap ${laps[0]}`)
  if (laps && laps[0] > laps[1]) throw new Error(`Laps ${laps} are the wrong way round`)
  if (laps && 'lapsPlanned' in session && laps[1] > session.lapsPlanned) {
    throw new Error(`This race has ${session.lapsPlanned} laps, not ${laps[1]}`)
  }
}

/** Looks up laps by driver and number. */
export function lapsOf(session: Session): LapsOf {
  const byDriver = new Map<string, Map<number, Lap>>()
  for (const lap of session.laps) {
    const laps = byDriver.get(lap.driver) ?? new Map<number, Lap>()
    byDriver.set(lap.driver, laps.set(lap.lap, lap))
  }
  return (driver) => byDriver.get(driver) ?? new Map()
}

/** Lap 1 to the last lap both drivers finished. Null when there is none. */
export function sharedLaps(laps: LapsOf, a: string, b: string): LapRange | null {
  const finished = (driver: string) =>
    Math.max(0, ...[...laps(driver).values()].filter((l) => l.endMs !== null).map((l) => l.lap))
  const last = Math.min(finished(a), finished(b))
  return last > 0 ? [1, last] : null
}

export const lapNumbers = ([from, to]: LapRange): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)

/** `b`'s end of the lap minus `a`'s. Positive means `a` is ahead. Null when either is unknown. */
export function leadMs(laps: LapsOf, a: string, b: string, lap: number): number | null {
  if (lap < 1) return 0
  const [endA, endB] = [laps(a).get(lap)?.endMs, laps(b).get(lap)?.endMs]
  return endA == null || endB == null ? null : endB - endA
}

/** The middle value, to the millisecond, halves away from zero. */
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((x, y) => x - y)
  const middle = Math.floor(sorted.length / 2)
  const upper = sorted[middle]
  if (upper === undefined) throw new Error('There is no median of nothing')
  const exact = sorted.length % 2 ? upper : (upper + (sorted[middle - 1] ?? upper)) / 2
  return Math.sign(exact) * Math.round(Math.abs(exact))
}

/** A view always has two drivers: the ones asked about, filled up from the top of the result. */
export function pairOf(session: Session, drivers: readonly string[]): [string, string] {
  const [first, second] = new Set([...drivers, ...session.result.map((row) => row.driver)])
  if (!first || !second) throw new Error('A session needs two drivers')
  return [first, second]
}

type RaceView = Extract<View, { page: 'race' }>

/** A race view about these drivers: the first two compared, the rest in the background. */
export function raceView(
  session: RaceSession,
  drivers: readonly string[],
  change: Partial<Pick<RaceView, 'laps' | 'rules' | 'chart' | 'tab'>> = {},
): RaceView {
  return {
    page: 'race',
    year: session.year,
    weekend: session.weekend,
    session: session.session,
    pair: pairOf(session, drivers),
    others: drivers.slice(2),
    laps: null,
    rules: [],
    chart: 'gap',
    tab: 'result',
    atLap: null,
    ...change,
  }
}

/** Cuts laps that are in order wherever one is missing: 3, 4, 5, 9 are two stretches. */
export function inARow<T>(laps: readonly T[], numberOf: (lap: T) => number): T[][] {
  const found: T[][] = []
  for (const lap of laps) {
    const open = found.at(-1)
    const before = open?.at(-1)
    if (open && before !== undefined && numberOf(before) === numberOf(lap) - 1) open.push(lap)
    else found.push([lap])
  }
  return found
}
