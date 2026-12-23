import {
  compareLaps,
  comparePace,
  type Evidence,
  explainGap,
  findMoments,
  gapByLap,
  getFacts,
  lapsBehindWinner,
  ledToTheEndFrom,
  longRuns,
  orderAfterLap,
  type Row,
  seasonStory,
  standingsAfter,
  typicalPace,
  tyreSets,
  withoutPenalty,
} from '@racepace/core/analysis'
import type { Rule } from '@racepace/core/rules'
import { type DriverLap, viewSchema } from '@racepace/core/view'
import { expect, test } from 'vitest'
import { replayFixture, seasonFixture, sessionFixture, unzip } from '../fixtures'

/**
 * Every answer was worked out twice: by `core`, and by `answers.py`, written by someone who saw
 * only docs/CALCULATIONS.md. Here the two must agree.
 */
type Case = {
  fixture: string
  call: string
  args: Args
  answer: unknown
  /** Laps that are altered first, for gaps in the data that none of our sessions has. */
  changed?: { driver: string; lap: number; field: string; value: unknown }[]
}
/** Each call has only some of these. */
type Args = {
  a: string
  b: string
  driver: string
  lap: number
  drivers: [string, ...string[]]
  laps: [number, number]
  rules: Rule[]
  first: DriverLap
  second: DriverLap
  kind: 'drivers' | 'teams'
  round: number
  names: [string, string]
}
const cases = unzip(new URL('./answers.json.gz', import.meta.url)) as Case[]

test.each([...new Set(cases.map((c) => c.call))])('%s agrees with the separate answers', (call) => {
  const wrong = cases
    .filter((c) => c.call === call)
    .flatMap((c) => {
      const ours = answer(c)
      return JSON.stringify(sorted(ours)) === JSON.stringify(sorted(c.answer))
        ? []
        : [{ fixture: c.fixture, args: c.args, ours, theirs: c.answer }]
    })
  expect(wrong).toEqual([])
})

test('every answer has its own id, and a view the page accepts', () => {
  const questions = new Map<string, string>()
  for (const { fixture, call, args } of cases.filter((c) => !DRAWN.includes(c.call))) {
    const { id, view } = ask({ fixture, call, args })
    const question = JSON.stringify([fixture, call, args])
    expect(questions.get(id) ?? question).toBe(question)
    questions.set(id, question)
    expect(viewSchema.parse(view)).toEqual(view)
  }
})

function ask({ fixture, call, args }: Omit<Case, 'answer'>): Evidence {
  if (call === 'seasonStory') return seasonStory(seasonFixture(fixture), args.kind, args.names)
  const session = sessionFixture(fixture)
  if (call === 'getFacts') return getFacts(session, args.drivers)
  if (session.kind === 'race' || session.kind === 'sprint') {
    const { a, b, laps, rules } = args
    switch (call) {
      case 'comparePace':
        return comparePace(session, a, b, { laps, rules })
      case 'explainGap':
        return explainGap(session, a, b, laps)
      case 'withoutPenalty':
        return withoutPenalty(session, seasonFixture(`${session.year}`), args.driver)
      case 'findMoments':
        return findMoments(session, laps, args.drivers)
    }
  }
  if (call === 'longRuns' && session.kind === 'practice') return longRuns(session, args.drivers)
  if (call === 'compareLaps' && session.kind === 'qualifying') {
    return compareLaps(session, replayFixture(fixture), args.first, args.second)
  }
  throw new Error(`No ${call} for ${fixture}`)
}

/** What the chart and the lists draw. It is plain rows, not evidence. */
const DRAWN = [
  'gapByLap',
  'orderAfterLap',
  'typicalPace',
  'ledToTheEndFrom',
  'tyreSets',
  'lapsBehindWinner',
  'standingsAfter',
]

function drawn({ fixture, call, args, changed = [] }: Case): unknown {
  if (call === 'standingsAfter')
    return standingsAfter(seasonFixture(fixture), args.kind, args.round)
  const original = sessionFixture(fixture)
  if (original.kind !== 'race' && original.kind !== 'sprint') throw new Error('Only for races')
  const session = {
    ...original,
    laps: original.laps.map((lap) => ({
      ...lap,
      ...Object.fromEntries(
        changed
          .filter((change) => change.driver === lap.driver && change.lap === lap.lap)
          .map(({ field, value }) => [field, value]),
      ),
    })),
  }
  switch (call) {
    case 'gapByLap':
      return gapByLap(session, args.a, args.b)
    case 'orderAfterLap':
      return orderAfterLap(session, args.lap)
    case 'ledToTheEndFrom':
      return ledToTheEndFrom(session)
    case 'tyreSets':
      return tyreSets(session, args.driver)
    case 'lapsBehindWinner':
      return lapsBehindWinner(session, args.driver)
    default:
      return typicalPace(session, args.laps, args.rules)
  }
}

/** Our evidence in the shape the Python script writes. */
function answer(asked: Case): unknown {
  if (DRAWN.includes(asked.call)) return drawn(asked)
  const evidence = ask(asked)
  switch (asked.call) {
    case 'comparePace':
      return paceAnswer(evidence)
    case 'explainGap':
      return gapAnswer(evidence)
    case 'withoutPenalty':
      return penaltyAnswer(evidence)
    case 'findMoments':
      return momentsAnswer(evidence)
    case 'getFacts':
      return factsAnswer(evidence)
    case 'longRuns':
      return runsAnswer(evidence)
    case 'compareLaps':
      return lapsAnswer(evidence, asked.args.first)
    case 'seasonStory':
      return seasonAnswer(evidence)
  }
}

/** The bare value: its number, name or code. */
function bare(row: Row | undefined, key: string): unknown {
  const value = row?.[key]
  if (!value) return null
  const { is, ...rest } = value
  return Object.values(rest)[0]
}

function found(evidence: Evidence) {
  const { outcome } = evidence
  return outcome.found ? outcome : null
}
const cantTell = ({ outcome }: Evidence) => ({
  found: false,
  reason: outcome.found ? null : outcome.reason,
})

function paceAnswer(evidence: Evidence) {
  const laps = {
    used: evidence.lapsUsed,
    leftOut: evidence.lapsLeftOut.map(({ lap, reason }) => [lap, reason]),
  }
  const result = found(evidence)
  if (!result) return { ...cantTell(evidence), ...laps }
  const ways = Object.fromEntries(
    (result.tables.ways ?? []).map((row) => {
      const way = { faster: bare(row, 'faster'), byMs: bare(row, 'by') }
      const counted = row.laps ? { ...way, laps: bare(row, 'laps') } : way
      return [bare(row, 'way'), row.by ? counted : null]
    }),
  )
  const { values } = result
  return {
    found: true,
    faster: bare(values, 'faster'),
    byMs: bare(values, 'by'),
    laps: bare(values, 'laps'),
    verdict: bare(values, 'verdict'),
    ways,
    ...laps,
  }
}

function gapAnswer(evidence: Evidence) {
  const result = found(evidence)
  if (!result) return cantTell(evidence)
  const { values, tables } = result
  return {
    found: true,
    ahead: bare(values, 'ahead'),
    leadMs: bare(values, 'lead'),
    gainedBy: bare(values, 'gainedBy'),
    gainedMs: bare(values, 'gained'),
    phases: (tables.phases ?? []).map((row) => ({
      phase: bare(row, 'phase'),
      from: bare(row, 'from'),
      to: bare(row, 'to'),
      gainedBy: bare(row, 'gainedBy'),
      gainedMs: bare(row, 'gained'),
      inPits:
        row.inPits?.is === 'name' ? evidence.asked.names : [bare(row, 'inPits')].filter(Boolean),
    })),
  }
}

function factsAnswer(evidence: Evidence) {
  const { values = {}, tables = {} } = found(evidence) ?? {}
  const listed = (table: string, key: string, driver: unknown) =>
    (tables[table] ?? []).filter((row) => bare(row, 'driver') === driver).map((r) => bare(r, key))
  return {
    rows: (tables.result ?? []).map((row) => {
      const driver = bare(row, 'driver')
      const who = { driver, place: bare(row, 'place') }
      if ('best' in row) return { ...who, bestMs: bare(row, 'best') }
      if ('q1' in row) {
        return { ...who, segmentsMs: ['q1', 'q2', 'q3'].map((segment) => bare(row, segment)) }
      }
      return {
        ...who,
        grid: bare(row, 'grid'),
        laps: bare(row, 'laps'),
        outcome: bare(row, 'outcome'),
        gapMs: bare(row, 'gapToWinner'),
        roadGapMs: bare(row, 'roadGapToWinner'),
        penaltyMs: bare(row, 'penalty'),
        points: bare(row, 'points'),
        tyres: listed('tyres', 'tyre', driver),
        stops: listed('stops', 'lap', driver),
      }
    }),
    ...('wonBy' in values && { wonByMs: bare(values, 'wonBy') }),
  }
}

function penaltyAnswer(evidence: Evidence) {
  const result = found(evidence)
  if (!result) return cantTell(evidence)
  const rows = (table: string, who: string, as: string) =>
    (result.tables[table] ?? []).map((row) => ({
      [as]: bare(row, who),
      place: bare(row, 'place'),
      placeWithout: bare(row, 'placeWithout'),
      points: bare(row, 'points'),
      pointsWithout: bare(row, 'pointsWithout'),
    }))
  return {
    found: true,
    rows: rows('result', 'driver', 'driver'),
    championship: {
      drivers: rows('drivers', 'name', 'name'),
      teams: rows('teams', 'name', 'name'),
    },
  }
}

function momentsAnswer(evidence: Evidence) {
  return {
    rows: (found(evidence)?.tables.moments ?? []).map((row) => ({
      moment: bare(row, 'what'),
      lap: bare(row, 'lap'),
      driver: bare(row, 'driver'),
      other: bare(row, 'other'),
      text: bare(row, 'text') ?? bare(row, 'state') ?? '',
    })),
  }
}

function lapsAnswer(evidence: Evidence, first: DriverLap) {
  const result = found(evidence)
  if (!result) return cantTell(evidence)
  const which = (row: Row | undefined) => {
    const lap = row?.faster
    if (lap?.is !== 'driver-lap') return null
    return lap.driver === first.driver && lap.lap === first.lap ? 'first' : 'second'
  }
  return {
    found: true,
    faster: which(result.values),
    byMs: bare(result.values, 'by'),
    sectors: (result.tables.sectors ?? []).map((row) =>
      row.by ? { faster: which(row), byMs: bare(row, 'by') } : null,
    ),
    corners: (result.tables.corners ?? []).map((row) => ({
      corner: bare(row, 'corner'),
      faster: which(row),
      byKph: bare(row, 'by'),
    })),
    cornersWithoutPositions: (result.tables.cornersWithoutPositions ?? []).map((row) =>
      bare(row, 'corner'),
    ),
  }
}

function runsAnswer(evidence: Evidence) {
  return {
    rows: (found(evidence)?.tables.runs ?? []).map((row) => ({
      driver: bare(row, 'driver'),
      tyre: bare(row, 'tyre'),
      from: bare(row, 'from'),
      laps: bare(row, 'laps'),
      medianMs: bare(row, 'median'),
    })),
  }
}

function seasonAnswer(evidence: Evidence) {
  const result = found(evidence)
  const round = (row: Row | undefined, key = 'round') => {
    const value = bare(row, key)
    return value === null ? null : Number(value)
  }
  const settled = round(result?.values, 'settledInRound')
  return {
    rounds: (result?.tables.rounds ?? []).map((row) => ({
      round: round(row),
      points: [bare(row, 'first'), bare(row, 'second')],
      leader: bare(row, 'leader'),
    })),
    changes: (result?.tables.changes ?? []).map((row) => round(row)),
    settled:
      settled === null
        ? null
        : {
            round: settled,
            at: bare(result?.values, 'settledAt'),
            name: bare(result?.values, 'champion'),
          },
  }
}

/** The same content with keys in one order, so only values are compared. */
function sorted(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sorted)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.entries(value)
      .sort(([x], [y]) => (x < y ? -1 : 1))
      .map(([key, inner]) => [key, sorted(inner)]),
  )
}
