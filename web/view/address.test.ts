import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import {
  type PracticeSession,
  type QualifyingSession,
  type RaceSession,
  type Season,
  seasonSchema,
  sessionSchema,
} from '@racepace/core/session'
import { expect, test } from 'vitest'
import {
  type PracticeView,
  practiceAddress,
  practiceViewIn,
  type QualifyingView,
  qualifyingAddress,
  qualifyingViewIn,
  type RaceView,
  raceAddress,
  raceViewIn,
  type SeasonView,
  seasonAddress,
  seasonViewIn,
} from './address'

/** A copied link has to open the screen it was copied from, and a broken one must not break the page. */

const read = (name: string): unknown =>
  JSON.parse(
    gunzipSync(
      readFileSync(new URL(`../../evals/fixtures/${name}.json.gz`, import.meta.url)),
    ).toString(),
  )
const race = sessionSchema.parse(read('2026-abu-dhabi-race.session')) as RaceSession
const qualifying = sessionSchema.parse(
  read('2026-sao-paulo-qualifying.session'),
) as QualifyingSession
const practice = sessionSchema.parse(read('2026-abu-dhabi-practice-2.session')) as PracticeSession
const season: Season = seasonSchema.parse(read('2026'))

const place = { year: 2026, weekend: 'abu-dhabi' }
const raceStart: RaceView = {
  page: 'race',
  ...place,
  session: 'race',
  pair: ['VER', 'PIA'],
  others: [],
  laps: null,
  rules: [],
  chart: 'gap',
  tab: 'result',
  atLap: 57,
}
const lapsStart: QualifyingView = {
  page: 'qualifying',
  year: 2026,
  weekend: 'sao-paulo',
  session: 'qualifying',
  first: { driver: 'NOR', lap: 23 },
  second: { driver: 'RUS', lap: 21 },
}
const runsStart: PracticeView = {
  page: 'practice',
  ...place,
  session: 'practice-2',
  drivers: ['VER', 'NOR'],
}
const seasonStart: SeasonView = {
  page: 'season',
  year: 2026,
  round: 23,
  standings: { of: 'drivers', names: ['ANT', 'VER'] },
}

const queryOf = (address: string) => address.split('?')[1] ?? ''

test.each<Partial<RaceView>>([
  {},
  { pair: ['NOR', 'RUS'], others: ['HAM', 'LEC'], laps: [40, 58], atLap: 12 },
  { rules: ['same-tyre', 'clear-air'], chart: 'pace', tab: 'points' },
])('a race link opens the same screen: %o', (change) => {
  const view = { ...raceStart, ...change }
  expect(raceViewIn(queryOf(raceAddress(view, raceStart)), raceStart, race)).toEqual(view)
})

test.each<Partial<QualifyingView>>([
  {},
  { first: { driver: 'NOR', lap: 19 }, second: { driver: 'NOR', lap: 23 } },
  { first: { driver: 'VER', lap: null } },
])('a qualifying link opens the same screen: %o', (change) => {
  const view = { ...lapsStart, ...change }
  const query = queryOf(qualifyingAddress(view, lapsStart))
  expect(qualifyingViewIn(query, lapsStart, qualifying)).toEqual(view)
})

test.each([[['VER', 'NOR']], [['HAM']], [[]]])(
  'a practice link opens the same screen: %o',
  (drivers) => {
    const view = { ...runsStart, drivers }
    const query = queryOf(practiceAddress(view, runsStart))
    expect(practiceViewIn(query, runsStart, practice)).toEqual(view)
  },
)

test.each<Partial<SeasonView>>([
  {},
  { round: 18, standings: { of: 'teams', names: ['mclaren', 'red_bull'] } },
  { standings: { of: 'drivers', names: [] } },
])('a season link opens the same screen: %o', (change) => {
  const view = { ...seasonStart, ...change }
  expect(seasonViewIn(queryOf(seasonAddress(view, seasonStart)), seasonStart, season)).toEqual(view)
})

test('a link with something that does not exist opens the page as it starts', () => {
  for (const query of ['pair=VER,VER', 'pair=VER,XYZ', 'laps=58-40', 'lap=99', 'chart=pie']) {
    expect(raceViewIn(query, raceStart, race)).toEqual(raceStart)
  }
  expect(qualifyingViewIn('laps=NOR-999,RUS-21', lapsStart, qualifying)).toEqual(lapsStart)
  expect(qualifyingViewIn('laps=NOR-23,NOR-23', lapsStart, qualifying)).toEqual(lapsStart)
  expect(practiceViewIn('drivers=XYZ', runsStart, practice)).toEqual(runsStart)
  expect(seasonViewIn('round=99', seasonStart, season)).toEqual(seasonStart)
})
