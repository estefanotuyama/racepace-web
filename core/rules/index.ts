import type { Lap, RaceSession } from '../session'

export { fastestLapPoint, mostPoints, pointsByPlace } from './points'

/** Laps of two drivers may differ in tyre age by this much and still be a fair comparison. */
const TYRE_AGE_LAPS = 3
/** A car this close to the one ahead at the start of a lap is held up by it. */
const TRAFFIC_MS = 1000

export const RULES = ['same-tyre', 'clear-air'] as const
/** What the visitor or the engineer can ask for on top of a clean lap. */
export type Rule = (typeof RULES)[number]

export type LeftOutReason =
  | 'no-lap'
  | 'start'
  | 'red-flag'
  | 'pit-lane'
  | 'not-green'
  | 'no-time'
  | 'different-tyre'
  | 'traffic'

/** Milliseconds to the car ahead when a lap starts. Infinity in clear air. */
export type Traffic = (lap: Lap) => number

/** Whether a lap is in a red flag period: from the flag to the restart, both included. */
export type InRedFlag = (lap: Lap) => boolean

/** Why a lap says nothing about pace, or null when it is clean. */
export function whyNotClean(lap: Lap | undefined, inRedFlag: InRedFlag): LeftOutReason | null {
  if (!lap || lap.endMs === null) return 'no-lap'
  if (lap.lap === 1) return 'start'
  if (inRedFlag(lap)) return 'red-flag'
  if (hasPitTime(lap)) return 'pit-lane'
  if (lap.track?.length !== 1 || lap.track[0] !== 'green') return 'not-green'
  if (lap.timeMs === null) return 'no-time'
  return null
}

/** What the rules need to know about the rest of the race. */
export type Surroundings = { inRedFlag: InRedFlag; traffic: Traffic }

/** Why two laps cannot be set side by side under these rules, or null when they can. */
export function whyNotComparable(
  a: Lap | undefined,
  b: Lap | undefined,
  rules: readonly Rule[],
  { inRedFlag, traffic }: Surroundings,
): LeftOutReason | null {
  const reason = whyNotClean(a, inRedFlag) ?? whyNotClean(b, inRedFlag)
  if (reason || !a || !b) return reason
  if (rules.includes('same-tyre') && !onSameTyre(a, b)) return 'different-tyre'
  if (rules.includes('clear-air') && Math.min(traffic(a), traffic(b)) < TRAFFIC_MS) return 'traffic'
  return null
}

const NOT_RACING = ['red', 'safety-car', 'virtual-safety-car']

/** Whether race control had stopped the racing at some point in the lap. */
export function isNeutralised(lap: Lap): boolean {
  return lap.track?.some((state) => NOT_RACING.includes(state)) ?? false
}

/** After a red flag the field starts again from standing, so the restart lap belongs to it too. */
export function redFlagsIn(session: RaceSession): InRedFlag {
  const inside = new Set<Lap>()
  const waiting = new Set<string>()
  for (const lap of [...session.laps].sort((x, y) => x.lap - y.lap)) {
    if (lap.track?.includes('red')) waiting.add(lap.driver)
    if (!waiting.has(lap.driver)) continue
    inside.add(lap)
    if (lap.track && !isNeutralised(lap)) waiting.delete(lap.driver)
  }
  return (lap) => inside.has(lap)
}

export function hasPitTime(lap: Lap): boolean {
  return lap.pitInMs !== null || lap.pitOutMs !== null
}

function onSameTyre(a: Lap, b: Lap): boolean {
  if (a.tyre === null || a.tyreAgeLaps === null || b.tyreAgeLaps === null) return false
  return a.tyre === b.tyre && Math.abs(a.tyreAgeLaps - b.tyreAgeLaps) <= TYRE_AGE_LAPS
}

/** Finds the traffic for every lap of a race from the moments cars crossed the line. */
export function trafficIn(session: RaceSession): Traffic {
  const crossings = session.laps
    .flatMap((lap) => (lap.endMs === null ? [] : [{ driver: lap.driver, atMs: lap.endMs }]))
    .sort((x, y) => x.atMs - y.atMs)
  return (lap) => {
    if (lap.startMs === null) return Number.POSITIVE_INFINITY
    const start = lap.startMs
    const ahead = crossings.findLast((c) => c.atMs <= start && c.driver !== lap.driver)
    return ahead ? start - ahead.atMs : Number.POSITIVE_INFINITY
  }
}
