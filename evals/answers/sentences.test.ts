import { comparePace, explainGap, findMoments, getFacts } from '@racepace/core/analysis'
import { fillIn } from '@racepace/core/protocol'
import { MAX_CALCULATIONS, openDesk } from '@racepace/engineer/tools'
import { expect, test } from 'vitest'
import { sessionFixture } from '../fixtures'
import { placeOf } from '../places'

/** The page writes answers with this, so a wrong cell is a wrong figure in front of a visitor. */

const race = sessionFixture('2026-abu-dhabi-race')
if (race.kind !== 'race') throw new Error('Wrong fixture')
const evidence = new Map([
  ['e1', getFacts(race, ['PIA', 'NOR'])],
  ['e2', explainGap(race, 'VER', 'PIA', null)],
  ['e3', findMoments(race, [55, 55], ['VER'])],
])
const fill = (text: string) => fillIn(text, evidence, (code) => code)

test('references become the official figures, by name, by driver and by laps', () => {
  expect(fill('Won by {e1.wonBy}, with Norris {e1.result.NOR.place}.').text).toBe(
    'Won by 1.672 s, with Norris 5th.',
  )
  expect(fill('The extra stop cost {e2.phases.14-15.gained}.').text).toBe(
    'The extra stop cost 20.594 s.',
  )
})

test('words from race control are always shown as a quote', () => {
  expect(fill('Race control: {e3.moments.notice.text}.').text).toMatch(/^Race control: “.*”\.$/)
})

test('a reference to nothing is reported, never filled with something else', () => {
  const missing = [
    '{e1.wonBy.NOR}',
    '{e1.result.VER.place}',
    '{e1.result.1.place}',
    '{e9.by}',
    '{e2.phases.1-99.gained}',
  ]
  expect(fill(missing.join(' ')).unknown).toEqual(missing)
})

test('half a reference is reported too, all of it', () => {
  expect(fill('He won by {e1.wonBy. Fine.').unknown).toEqual(['{e1.wonBy.'])
})

test('evidence keeps its name in the next question, so old answers still read right', () => {
  const pace = (rules: ('same-tyre' | 'clear-air')[]) =>
    comparePace(race, 'VER', 'PIA', { laps: null, rules })
  const first = openDesk(placeOf('abu-dhabi-race').view)
  first.keep(pace([]))
  const second = openDesk(first.view, first.evidence)
  second.keep(pace(['same-tyre']))
  expect(fillIn('{e1.by}, then {e2.by}', second.evidence, (code) => code).text).toBe(
    '0.257 s, then 0.057 s',
  )
})

test('one answer cannot run up calculations without end, however it asks for them', () => {
  const desk = openDesk(placeOf('abu-dhabi-race').view)
  const others = race.entries.map((entry) => entry.driver).filter((driver) => driver !== 'VER')
  const told = others.map((other) =>
    desk.keep(comparePace(race, 'VER', other, { laps: null, rules: [] })),
  )
  expect(desk.evidence.size).toBe(MAX_CALCULATIONS)
  expect(told.at(-1)).toContain('Limit reached')
})
