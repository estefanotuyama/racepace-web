import type { RaceSession } from '../session'

const RACE = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
const SPRINT = [8, 7, 6, 5, 4, 3, 2, 1]
/** Only the first three scored in the first year with sprints. */
const SPRINT_2021 = [3, 2, 1]
/** Until 2024 the fastest lap of a race was worth a point to a driver in the first ten. */
const FASTEST_LAP = { from: 2019, to: 2024, points: 1, places: 10 }

/** What each place is worth, best first. */
export function pointsByPlace(year: number, kind: 'race' | 'sprint'): readonly number[] {
  return kind === 'race' ? RACE : year === 2021 ? SPRINT_2021 : SPRINT
}

/** The point for the fastest lap goes to `driver` for finishing in any of the first `places`. */
export function fastestLapPoint(
  session: RaceSession,
): { driver: string; points: number; places: number } | null {
  const { year, kind } = session
  if (kind !== 'race' || year < FASTEST_LAP.from || year > FASTEST_LAP.to) return null
  const fastest = session.laps
    .filter((lap) => lap.timeMs !== null && !lap.deleted)
    .toSorted((x, y) => (x.timeMs ?? 0) - (y.timeMs ?? 0))[0]
  return fastest ? { ...FASTEST_LAP, driver: fastest.driver } : null
}

/** The most one driver or one team can score in a session. */
export function mostPoints(year: number, kind: 'race' | 'sprint', of: 'drivers' | 'teams'): number {
  const [first = 0, second = 0] = pointsByPlace(year, kind)
  const hasExtra = kind === 'race' && year >= FASTEST_LAP.from && year <= FASTEST_LAP.to
  return first + (of === 'teams' ? second : 0) + (hasExtra ? FASTEST_LAP.points : 0)
}
