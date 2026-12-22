import { applyCommand, commandSchema, type View, viewSchema } from '@racepace/core/view'
import { expect, test } from 'vitest'

const race: View = {
  page: 'race',
  year: 2026,
  weekend: 'abu-dhabi',
  session: 'race',
  pair: ['VER', 'PIA'],
  others: ['NOR'],
  laps: null,
  rules: [],
  chart: 'gap',
  tab: 'result',
  atLap: null,
}

test('a command changes only what it names, and the old view is left alone', () => {
  const next = applyCommand(race, { do: 'choose-laps', laps: [40, 58] })

  expect(next).toEqual({ ...race, laps: [40, 58] })
  expect(race.laps).toBeNull()
})

test('"back to my view" returns exactly the view from before', () => {
  const moved = applyCommand(race, { do: 'choose-rules', rules: ['same-tyre'] })

  expect(moved).not.toEqual(race)
  expect(moved && applyCommand(moved, { do: 'restore', view: race })).toEqual(race)
})

test('a driver is never both compared and in the background', () => {
  const next = applyCommand(race, { do: 'compare-drivers', drivers: ['NOR', 'PIA'] })

  expect(next).toMatchObject({ pair: ['NOR', 'PIA'], others: [] })
})

test('a command from another page is refused instead of guessed', () => {
  expect(applyCommand(race, { do: 'go-to-round', round: 3 })).toBeNull()
})

test.each([
  { do: 'compare-drivers', drivers: ['VER', 'VER'] },
  { do: 'choose-laps', laps: [58, 40] },
  { do: 'choose-rules', rules: ['ignore-everything'] },
  { do: 'choose-rules', rules: ['same-tyre', 'same-tyre'] },
  { do: 'show-standings', standings: { of: 'teams', names: ['VER'] } },
  { do: 'restore', view: { ...race, others: ['VER'] } },
  { do: 'restore', view: { ...race, session: 'qualifying' } },
  { do: 'delete-race' },
])('a command that makes no sense is not accepted: %j', (command) => {
  expect(commandSchema.safeParse(command).success).toBe(false)
})

test('a view survives being written into a link and read back', () => {
  expect(viewSchema.parse(JSON.parse(JSON.stringify(race)))).toEqual(race)
})
