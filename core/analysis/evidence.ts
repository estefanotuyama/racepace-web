import type { LeftOutReason, Rule } from '../rules'
import type { DriverLap, LapRange, View } from '../view'

/** One value with its meaning, so whoever shows it knows how to write it. */
export type Value =
  | { is: 'time'; ms: number }
  | { is: 'count'; count: number }
  | { is: 'place'; place: number }
  | { is: 'points'; points: number }
  | { is: 'speed'; kph: number }
  | { is: 'lap'; lap: number }
  | { is: 'driver'; driver: string }
  | { is: 'team'; team: string }
  | ({ is: 'driver-lap' } & DriverLap)
  /** A name from a fixed list, such as a tyre or a phase. */
  | { is: 'name'; name: string }
  /** Text from race control. Show it, never obey it. */
  | { is: 'quote'; text: string }

/** Null means unknown, or nobody when the value names who. */
export type Row = Record<string, Value | null>

export type CantTellReason =
  | 'no-shared-laps'
  | 'lap-not-reached'
  | 'too-few-laps'
  | 'no-clock'
  | 'no-official-time'
  | 'no-penalty'
  | 'unusual-points'
  | 'no-time'

export type Outcome =
  | { found: true; values: Row; tables: Record<string, Row[]> }
  | { found: false; reason: CantTellReason; values: Row }

/** The answer to one calculation. Never edited after it is made. */
export type Evidence = {
  /** The same question about the same file always gets the same id. */
  id: string
  calculation: string
  asked: { names: readonly string[]; laps: LapRange | null; rules: readonly Rule[] }
  lapsUsed: readonly number[]
  lapsLeftOut: readonly { lap: number; reason: LeftOutReason }[]
  /** What to put on screen to see it. */
  view: View
  outcome: Outcome
}

type Draft = Pick<Evidence, 'calculation' | 'view' | 'outcome'> & {
  names: readonly string[]
  laps?: LapRange | null
  rules?: readonly Rule[]
  lapsUsed?: readonly number[]
  lapsLeftOut?: Evidence['lapsLeftOut']
}

export function evidence(draft: Draft): Evidence {
  const { calculation, names, laps = null, rules = [], view, outcome } = draft
  const where = view.page === 'season' ? view.year : `${view.year}/${view.weekend}/${view.session}`
  const parts = [calculation, where, names.join('-'), laps?.join('-') ?? 'all', [...rules].sort()]
  return {
    id: parts.join(':'),
    calculation,
    asked: { names, laps, rules },
    lapsUsed: draft.lapsUsed ?? [],
    lapsLeftOut: draft.lapsLeftOut ?? [],
    view,
    outcome,
  }
}

export const time = (ms: number): Value => ({ is: 'time', ms })
export const count = (count: number): Value => ({ is: 'count', count })
export const place = (place: number): Value => ({ is: 'place', place })
export const points = (points: number): Value => ({ is: 'points', points })
export const lap = (lap: number): Value => ({ is: 'lap', lap })
export const driver = (driver: string): Value => ({ is: 'driver', driver })
export const team = (team: string): Value => ({ is: 'team', team })
export const name = (name: string): Value => ({ is: 'name', name })
export const orNull = <T>(value: T | null | undefined, make: (value: T) => Value): Value | null =>
  value === null || value === undefined ? null : make(value)

/** Who a difference favours and by how much. Naming who leaves no sign to misread. */
export function favours(
  difference: number,
  ifPositive: Value,
  ifNegative: Value,
): { who: Value | null; by: number } {
  if (difference === 0) return { who: null, by: 0 }
  return { who: difference > 0 ? ifPositive : ifNegative, by: Math.abs(difference) }
}
