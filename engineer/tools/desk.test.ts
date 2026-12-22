import type { EngineerEvent } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { expect, test } from 'vitest'
import { openDesk } from './index'

const view: View = {
  page: 'race',
  year: 2026,
  weekend: 'abu-dhabi',
  session: 'race',
  pair: ['VER', 'PIA'],
  others: [],
  laps: null,
  rules: [],
  chart: 'gap',
  tab: 'result',
  atLap: null,
}

test('a view that cannot exist never reaches the page, and the model hears why', () => {
  const told: EngineerEvent[] = []
  const desk = openDesk(view, new Map(), (event) => told.push(event))

  expect(desk.show([{ do: 'choose-laps', laps: [30, 20] }])).toContain('must not come after')
  expect(desk.show([{ do: 'compare-drivers', drivers: ['VER', 'VER'] }])).toContain('themselves')
  expect(told).toEqual([])
  expect(desk.view).toEqual(view)
})
