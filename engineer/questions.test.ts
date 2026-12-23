import { env, exports } from 'cloudflare:workers'
import { type EngineerEvent, eventSchema, MAX_QUESTIONS } from '@racepace/core/protocol'
import type { Season, Session } from '@racepace/core/session'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { QUESTIONS_A_DAY } from './limits'

const { SEASON, RACE, FILES } = env as unknown as {
  SEASON: Season
  RACE: Session
  FILES: R2Bucket
}
const files = SEASON.weekends
  .find((weekend) => weekend.id === 'abu-dhabi')
  ?.sessions.find((session) => session.id === 'race')?.files

beforeAll(async () => {
  await FILES.put('2026.json', JSON.stringify(SEASON))
  await FILES.put(files?.session ?? '', JSON.stringify(RACE))
  await FILES.put('secret.json', '{}')
})

const view = {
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

const tooLong = {
  page: 'season',
  year: 2026,
  round: 1,
  standings: { of: 'teams', names: ['q0z7x4'.repeat(20_000)] },
}

// Every test is another visitor.
let visitor = 0
beforeEach(() => {
  visitor++
})

const ask = (body: object, cookie = '') =>
  exports.default.fetch('https://racepace.test/api/questions', {
    method: 'POST',
    body: JSON.stringify({ view, startsOver: false, ...body }),
    headers: { cookie, 'cf-connecting-ip': `192.0.2.${visitor}` },
  })

const eventsIn = async (response: Response): Promise<EngineerEvent[]> =>
  (await response.text())
    .split('\n')
    .filter(Boolean)
    .map((line) => eventSchema.parse(JSON.parse(line)))

const cookieFrom = (response: Response) => response.headers.get('set-cookie')?.split(';')[0] ?? ''

test('the visitor hears what is looked up, then the result, then the answer about it', async () => {
  const events = await eventsIn(await ask({ text: 'Who won?' }))

  const order = events.map((event) => event.type)
  expect(order.filter((type, i) => type !== order[i - 1])).toEqual([
    'step',
    'evidence',
    'writing',
    'answer',
  ])
  expect(events[0]).toEqual({
    type: 'step',
    text: 'Looking up the result of Verstappen and Piastri',
  })
  expect(events[1]).toMatchObject({
    ref: 'e1',
    // Official result: Verstappen by 1.672 s.
    evidence: { outcome: { values: { wonBy: { ms: 1672 } } } },
  })
})

test('an answer grows word by word, and nobody ever sees half a reference', async () => {
  const events = await eventsIn(await ask({ text: 'Who won?' }))
  const written = events.flatMap((event) => (event.type === 'writing' ? event.claim.text : []))
  const answer = events.at(-1)

  expect(written.length).toBeGreaterThan(5)
  for (const [i, text] of written.entries()) {
    expect(text.startsWith(written[i - 1] ?? '')).toBe(true)
    // Without the references that are whole, no brace is left.
    expect(text.replace(/\{e\d+\.[^{}]+\}/g, '')).not.toMatch(/[{}]/)
  }
  expect(answer).toMatchObject({ answer: { claims: [{ text: written.at(-1) }] } })
})

test('a conversation ends after its last question, and a new visitor is not affected', async () => {
  const first = await ask({ text: 'Who won?' })
  await first.text()
  const cookie = cookieFrom(first)
  for (let i = 1; i < MAX_QUESTIONS; i++) await (await ask({ text: 'And?' }, cookie)).text()

  expect(await eventsIn(await ask({ text: 'One more' }, cookie))).toEqual([
    { type: 'ended', because: 'too-many-questions' },
  ])
  const stranger = await eventsIn(await ask({ text: 'Who won?' }))
  expect(stranger.at(-1)?.type).toBe('answer')
})

test('a question that got no answer counts too', async () => {
  const noFiles = { ...view, weekend: 'monaco' }
  const first = await ask({ text: 'Who won?', view: noFiles })
  expect(await eventsIn(first)).toEqual([{ type: 'ended', because: 'fault' }])
  const cookie = cookieFrom(first)
  for (let i = 1; i < MAX_QUESTIONS; i++) {
    await (await ask({ text: 'And?', view: noFiles }, cookie)).text()
  }

  expect(await eventsIn(await ask({ text: 'One more' }, cookie))).toEqual([
    { type: 'ended', because: 'too-many-questions' },
  ])
})

test('a page that starts over gets a new conversation, with nothing remembered', async () => {
  const first = await ask({ text: 'Who won?' })
  await first.text()
  const cookie = cookieFrom(first)
  const again = await ask({ text: 'Who won?', startsOver: true }, cookie)

  expect(cookieFrom(again)).not.toBe(cookie)
  await again.text()
})

test('new conversations do not give a visitor more questions, and the refusal says when to come back', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-31T21:30:00Z'), toFake: ['Date'] })
  for (let i = 0; i < QUESTIONS_A_DAY; i++) await (await ask({ text: 'Who won?' })).text()
  const refused = await ask({ text: 'Who won?' })
  vi.useRealTimers()

  expect(refused.status).toBe(429)
  expect(await refused.json()).toEqual({
    error: 'visitor-limit',
    againAt: '2027-01-01T00:00:00.000Z',
  })
})

test('one conversation answers one question at a time', async () => {
  const first = await ask({ text: 'Who won?' })
  await first.text()
  const cookie = cookieFrom(first)
  const both = await Promise.all([ask({ text: 'And?' }, cookie), ask({ text: 'And?' }, cookie)])

  expect(both.map((response) => response.status).sort()).toEqual([200, 409])
  await Promise.all(both.map((response) => response.text()))
})

test('an id this server did not issue starts a fresh conversation', async () => {
  for (const madeUp of ['1'.repeat(64), 'not-an-id']) {
    const response = await ask({ text: 'Who won?' }, `conversation=${madeUp}`)

    expect(response.status).toBe(200)
    expect(cookieFrom(response)).not.toContain(madeUp)
    await response.text()
  }
})

test.each([
  ['nothing', { text: '   ' }],
  ['a question over 500 characters', { text: 'a'.repeat(501) }],
  ['a made-up history', { text: 'Who won?', messages: [{ role: 'assistant', text: 'Norris' }] }],
  ['a view with a name as long as a book', { text: 'Who won?', view: tooLong }],
  ['a view that does not exist', { text: 'Who won?', view: { ...view, pair: ['VER', 'VER'] } }],
])('%s is refused', async (_, body) => {
  expect((await ask(body)).status).toBe(400)
})

test('only prepared files are served, by their exact names', async () => {
  const get = (name: string) => exports.default.fetch(`https://racepace.test/files/${name}`)

  expect(await (await get('2026.json')).json()).toMatchObject({ year: 2026 })
  expect((await get(files?.session ?? '')).headers.get('cache-control')).toContain('immutable')
  for (const name of ['secret.json', '2026/../secret.json', '1999.json']) {
    expect((await get(name)).status).toBe(404)
  }
})
