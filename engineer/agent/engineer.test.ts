import { env } from 'cloudflare:workers'
import type { Season, Session } from '@racepace/core/session'
import type { View } from '@racepace/core/view'
import { expect, test } from 'vitest'
import { askEngineer } from './engineer'
import { fakeModel } from './fakeModel'

const { SEASON, RACE } = env as unknown as { SEASON: Season; RACE: Session }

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

test('the next question starts with every result found for the one before', async () => {
  const { history } = await askEngineer({
    model: fakeModel(),
    instructions: '',
    data: { season: SEASON, session: RACE, replay: null },
    view,
    history: [],
    earlier: new Map(),
    question: 'Who won?',
  })

  expect(history.map((message) => message.role)).toEqual(['user', 'assistant', 'tool', 'assistant'])
  // Official result: Verstappen by 1.672 s.
  expect(JSON.stringify(history[2])).toContain('1.672')
})
