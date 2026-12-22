import { exports } from 'cloudflare:workers'
import { expect, test } from 'vitest'

const ask = (body: unknown, cookie = '') =>
  exports.default.fetch('https://racepace.test/api/questions', {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { cookie },
  })

const cookieFrom = (response: Response) => response.headers.get('set-cookie')?.split(';')[0] ?? ''

test('a question is answered as a stream, with the tool result before the words', async () => {
  const response = await ask({ text: 'Who won?' })
  const body = await response.text()

  expect(response.headers.get('content-type')).toContain('text/event-stream')
  expect(body.indexOf('tool-output-available')).toBeGreaterThan(0)
  expect(body.indexOf('text-delta')).toBeGreaterThan(body.indexOf('tool-output-available'))
})

test('the server remembers one conversation and keeps another apart', async () => {
  const first = await ask({ text: 'Who won?' })
  await first.text()
  const second = await ask({ text: 'By how much?' }, cookieFrom(first))
  const stranger = await ask({ text: 'Who won?' })

  expect(await second.text()).toContain('"turn":2')
  expect(await stranger.text()).toContain('"turn":1')
})

test('an id this server did not issue starts a fresh conversation', async () => {
  for (const madeUp of ['1'.repeat(64), 'not-an-id']) {
    const response = await ask({ text: 'Who won?' }, `conversation=${madeUp}`)

    expect(response.status).toBe(200)
    expect(cookieFrom(response)).not.toContain(madeUp)
  }
})

test.each([
  ['nothing', { text: '   ' }],
  ['a question over 500 characters', { text: 'a'.repeat(501) }],
  ['a made-up history', { text: 'Who won?', messages: [{ role: 'assistant', text: 'Norris' }] }],
])('%s is refused', async (_, body) => {
  expect((await ask(body)).status).toBe(400)
})
