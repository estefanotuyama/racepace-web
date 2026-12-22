import {
  type InRedFlag,
  type LeftOutReason,
  type Rule,
  redFlagsIn,
  trafficIn,
  whyNotClean,
  whyNotComparable,
} from '../rules'
import type { RaceSession } from '../session'
import type { LapRange } from '../view'
import { count, driver, type Evidence, evidence, favours, name, type Row, time } from './evidence'
import {
  expectAskable,
  type LapsOf,
  lapNumbers,
  lapsOf,
  median,
  raceView,
  sharedLaps,
} from './laps'

/** With fewer laps than this one odd lap decides the answer. */
export const FEWEST_LAPS = 5
/** Under this, half of the laps of a race often name the other driver. */
const TOO_CLOSE_MS = 100
/** Two answers are not the same size when they are further apart than both of these. */
const SAME_SIZE_MS = 200
const SAME_SIZE_TIMES = 1.5

/** Somebody was faster on paper, and it means nothing. */
export const isTooClose = ({ outcome: { values } }: Evidence): boolean =>
  values.verdict?.is === 'name' && values.verdict.name === 'too-close'

type Counted = { difference: number; laps: number }

/** Who was faster, over which laps, and whether other fair ways of counting agree. */
export function comparePace(
  session: RaceSession,
  a: string,
  b: string,
  asked: { laps: LapRange | null; rules: readonly Rule[] },
): Evidence {
  expectAskable(session, [a, b], asked.laps)
  const common = {
    calculation: 'pace',
    names: [a, b],
    laps: asked.laps,
    rules: asked.rules,
    view: raceView(session, [a, b], { laps: asked.laps, rules: [...asked.rules], chart: 'pace' }),
  }
  const laps = lapsOf(session)
  const shared = sharedLaps(laps, a, b)
  if (!shared) {
    return evidence({ ...common, outcome: { found: false, reason: 'no-shared-laps', values: {} } })
  }

  const range = asked.laps ?? shared
  const inRedFlag = redFlagsIn(session)
  const surroundings = { inRedFlag, traffic: trafficIn(session) }
  const sideBySide = (rules: readonly Rule[]) => {
    const used: number[] = []
    const leftOut: { lap: number; reason: LeftOutReason }[] = []
    for (const lap of lapNumbers(range)) {
      const reason = whyNotComparable(laps(a).get(lap), laps(b).get(lap), rules, surroundings)
      if (reason) leftOut.push({ lap, reason })
      else used.push(lap)
    }
    return { used, leftOut, counted: pairedDifference(laps, a, b, used) }
  }

  const { used, leftOut, counted: result } = sideBySide(asked.rules)
  const draft = { ...common, lapsUsed: used, lapsLeftOut: leftOut }
  if (!result) {
    const values = { laps: count(used.length), needed: count(FEWEST_LAPS) }
    return evidence({ ...draft, outcome: { found: false, reason: 'too-few-laps', values } })
  }

  const sameLaps = sideBySide([]).counted
  const allCleanLaps = separateDifference(laps, a, b, range, inRedFlag)
  const sameTyre = sideBySide(['same-tyre']).counted
  const values: Row = {
    ...fasterRow(result, a, b),
    laps: count(result.laps),
    verdict: name(verdict(result, [sameLaps, allCleanLaps], sameTyre)),
  }
  const ways: Row[] = [
    { way: name('same-laps'), ...wayRow(sameLaps, a, b) },
    { way: name('all-clean-laps'), ...wayRow(allCleanLaps, a, b), laps: null },
    { way: name('same-tyre'), ...wayRow(sameTyre, a, b) },
  ]
  return evidence({ ...draft, outcome: { found: true, values, tables: { ways } } })
}

function pairedDifference(laps: LapsOf, a: string, b: string, used: number[]): Counted | null {
  if (used.length < FEWEST_LAPS) return null
  const differences = used.flatMap((lap) => {
    const [x, y] = [laps(a).get(lap)?.timeMs, laps(b).get(lap)?.timeMs]
    return x == null || y == null ? [] : [x - y]
  })
  return { difference: median(differences), laps: used.length }
}

/** Each driver on their own clean laps, however many the other has. */
function separateDifference(
  laps: LapsOf,
  a: string,
  b: string,
  range: LapRange,
  inRedFlag: InRedFlag,
): Counted | null {
  const [x, y] = [a, b].map((who) =>
    lapNumbers(range).flatMap((number) => {
      const lap = laps(who).get(number)
      return lap?.timeMs != null && whyNotClean(lap, inRedFlag) === null ? [lap.timeMs] : []
    }),
  )
  if (!x || !y) return null
  const fewest = Math.min(x.length, y.length)
  return fewest < FEWEST_LAPS ? null : { difference: median(x) - median(y), laps: fewest }
}

/** Whether it means anything, and whether the other fair ways of counting say the same. */
function verdict(result: Counted, others: (Counted | null)[], sameTyre: Counted | null) {
  if (Math.abs(result.difference) < TOO_CLOSE_MS) return 'too-close'
  const answers = [...others, sameTyre].flatMap((way) => (way ? [way.difference] : []))
  const sign = Math.sign(result.difference)
  if (answers.some((difference) => Math.sign(difference) !== sign)) return 'changes'
  if (!sameTyre) return 'unknown'
  const sizes = [result.difference, ...answers].map(Math.abs)
  const [smallest, largest] = [Math.min(...sizes), Math.max(...sizes)]
  const apart = largest - smallest > SAME_SIZE_MS && largest > smallest * SAME_SIZE_TIMES
  return apart ? 'size-changes' : 'holds'
}

function fasterRow({ difference }: Counted, a: string, b: string): Row {
  const { who, by } = favours(difference, driver(b), driver(a))
  return { faster: who, by: time(by) }
}

function wayRow(way: Counted | null, a: string, b: string): Row {
  return way
    ? { ...fasterRow(way, a, b), laps: count(way.laps) }
    : { faster: null, by: null, laps: null }
}
