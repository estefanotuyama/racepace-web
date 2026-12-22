import { compareLaps, comparePace, explainGap, getFacts, steadyRuns } from '@racepace/core/analysis'
import { expect, test } from 'vitest'
import { replayFixture, sessionFixture } from '../fixtures'

/** What the comparison with Python cannot reach: missing data, and questions that make no sense. */

const race = sessionFixture('2026-abu-dhabi-race')
const qualifying = sessionFixture('2026-sao-paulo-qualifying')

test('a car without positions is never reported as equal in every corner', () => {
  if (qualifying.kind !== 'qualifying') throw new Error('Wrong fixture')
  const replay = replayFixture('2026-sao-paulo-qualifying')
  const without = { ...replay, cars: replay.cars.filter((car) => car.driver !== 'RUS') }
  const { outcome } = compareLaps(
    qualifying,
    without,
    { driver: 'NOR', lap: 23 },
    { driver: 'RUS', lap: 21 },
  )

  expect(outcome.found && outcome.tables.corners).toEqual([])
  expect(outcome.found && outcome.tables.cornersWithoutPositions).toHaveLength(15)
})

test('the qualifying view shows the laps that set the places', () => {
  // Russell's fastest lap of the day was in Q2. Pole was decided in Q3.
  expect(getFacts(qualifying, ['NOR', 'RUS']).view).toMatchObject({
    first: { driver: 'NOR', lap: 23 },
    second: { driver: 'RUS', lap: 21 },
  })
})

test('a question about somebody or something that is not there is an error, not an answer', () => {
  if (race.kind !== 'race') throw new Error('Wrong fixture')
  const pace = { laps: null, rules: [] }

  expect(() => comparePace(race, 'VER', 'ZZZ', pace)).toThrow('ZZZ')
  expect(() => comparePace(race, 'VER', 'VER', pace)).toThrow('twice')
  expect(() => explainGap(race, 'VER', 'PIA', [40, 20])).toThrow('wrong way round')
  expect(() => explainGap(race, 'VER', 'PIA', [40, 80])).toThrow('58 laps')
  expect(() => explainGap(race, 'VER', 'PIA', [0, 5])).toThrow('no lap 0')
})

test('a slow lap ends a long run, and enough laps after it are another one', () => {
  const practice = sessionFixture('2026-abu-dhabi-practice-2')
  if (practice.kind !== 'practice') throw new Error('Wrong fixture')
  const [lap] = practice.laps
  if (!lap) throw new Error('No laps')
  const steady = { ...lap, stint: 1, track: ['green' as const], pitInMs: null, pitOutMs: null }
  // Six laps, a slow one, seven laps.
  const laps = Array.from({ length: 14 }, (_, i) => ({
    ...steady,
    lap: i + 1,
    timeMs: i === 6 ? 120_000 : 90_000,
  }))
  const runs = steadyRuns({ ...practice, laps }, null)

  expect(runs.map((run) => [run.laps[0]?.lap, run.laps.length])).toEqual([
    [1, 6],
    [8, 7],
  ])
})
