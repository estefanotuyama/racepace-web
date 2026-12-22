import { explainGap, getFacts } from '@racepace/core/analysis'
import { fillIn } from '@racepace/core/protocol'
import { expect, test } from 'vitest'
import { sessionFixture } from '../fixtures'

/** The page writes answers with this, so a wrong cell is a wrong figure in front of a visitor. */

const race = sessionFixture('2026-abu-dhabi-race')
if (race.kind !== 'race') throw new Error('Wrong fixture')
const evidence = new Map([
  ['e1', getFacts(race, ['PIA', 'NOR'])],
  ['e2', explainGap(race, 'VER', 'PIA', null)],
])
const fill = (text: string) => fillIn(text, evidence, (code) => code)

test('references become the official figures, by name, by driver and by row', () => {
  expect(fill('Won by {e1.wonBy}, with Norris {e1.result.NOR.place}.').text).toBe(
    'Won by 1.672 s, with Norris 5th.',
  )
  expect(fill('It began with the {e2.phases.1.phase}.').text).toBe('It began with the start.')
})

test('a reference to nothing is reported, never filled with something else', () => {
  const missing = [
    '{e1.result.VER.place}',
    '{e1.result.1.place}',
    '{e9.by}',
    '{e2.phases.99.gained}',
  ]
  expect(fill(missing.join(' ')).unknown).toEqual(missing)
})
