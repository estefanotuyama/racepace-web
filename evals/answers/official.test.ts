import {
  behindFirst,
  compareLaps,
  lapThatSet,
  orderInPart,
  partReached,
  seasonStory,
  withoutPenalty,
} from '@racepace/core/analysis'
import { expect, test } from 'vitest'
import { seasonFixture, sessionFixture } from '../fixtures'

test('the distance to the first, against the published times', () => {
  const qualifying = sessionFixture('2026-sao-paulo-qualifying')
  const practice = sessionFixture('2026-abu-dhabi-practice-2')
  if (qualifying.kind !== 'qualifying' || practice.kind !== 'practice')
    throw new Error('Wrong file')

  // Norris 1:27.470, Russell 1:27.674.
  expect(behindFirst(qualifying, 'RUS')).toBe(204)
  // Verstappen has no time in Q3.
  expect(behindFirst(qualifying, 'VER')).toBeNull()
  // Norris 1:25.178, Verstappen 1:25.319.
  expect(behindFirst(practice, 'VER')).toBe(141)
})

test('a driver who went on without setting a time is not out in the part before', () => {
  const session = sessionFixture('2026-sao-paulo-qualifying')
  if (session.kind !== 'qualifying') throw new Error('Wrong file')

  // Verstappen was third in Q1, went on to Q2 and set no time there. He is 16th of 22.
  expect(orderInPart(session, 1)[2]?.driver).toBe('VER')
  expect(partReached(session, 'VER')).toBe(2)
  // Colapinto, 17th, was the first of the six who went out in Q1.
  expect(partReached(session, 'COL')).toBe(1)
  expect(partReached(session, 'ALB')).toBe(3)
})

test('a driver who lost every time does not push others into the wrong part', () => {
  const session = sessionFixture('2026-miami-qualifying')
  if (session.kind !== 'qualifying') throw new Error('Wrong file')

  // Hadjar drove in Q3 and was placed last, so everybody behind him moved up one place.
  expect(partReached(session, 'HAD')).toBe(3)
  // Hülkenberg is 10th now, but his last official time is from Q2. Lindblad is 16th, with one from Q1.
  expect(partReached(session, 'HUL')).toBe(2)
  expect(partReached(session, 'LIN')).toBe(1)
})

test('two laps can be compared by sector when nobody recorded where the cars were', () => {
  const session = sessionFixture('2026-sao-paulo-qualifying')
  if (session.kind !== 'qualifying') throw new Error('Wrong file')
  const lapOf = (driver: string) => ({ driver, lap: lapThatSet(session, driver, 3) ?? 0 })
  const { outcome } = compareLaps(session, null, lapOf('NOR'), lapOf('RUS'))
  if (!outcome.found) throw new Error('Both have a time')

  // Norris 1:27.470, Russell 1:27.674, so what the sectors say has to add up to 0.204 s.
  const total = (outcome.tables.sectors ?? []).reduce((sum, { faster, by }) => {
    const isNorris = faster?.is === 'driver-lap' && faster.driver === 'NOR'
    return sum + (by?.is === 'time' ? (isNorris ? by.ms : -by.ms) : Number.NaN)
  }, 0)
  expect(Math.abs(total - 204)).toBeLessThanOrEqual(2)
  expect(outcome.tables.corners).toEqual([])
})

test('the point for the fastest lap stays with its driver when a penalty is taken away', () => {
  const race = sessionFixture('2024-sao-paulo-race')
  if (race.kind !== 'race') throw new Error('Wrong file')

  // Verstappen won in Brazil with the fastest lap, 26 points. Piastri was 7th on the road, and 10 s
  // for a collision put him behind Tsunoda.
  const { outcome } = withoutPenalty(race, seasonFixture('2024'), 'PIA')
  expect(outcome).toMatchObject({
    found: true,
    tables: {
      result: [
        { driver: { driver: 'PIA' }, pointsWithout: { points: 6 } },
        { driver: { driver: 'TSU' }, pointsWithout: { points: 4 } },
      ],
    },
  })
})

test('the title is settled when nobody can score enough any more, fastest laps included', () => {
  // Verstappen was champion of 2023 after the sprint in Qatar. After Japan, a race weekend before,
  // he was 177 points ahead with 180 to come, six of them for fastest laps.
  const { outcome } = seasonStory(seasonFixture('2023'), 'drivers', ['VER', 'PER'])
  expect(outcome.values).toMatchObject({
    champion: { driver: 'VER' },
    settledAt: { name: 'Qatar Grand Prix' },
  })
})
