import { generateText, simulateReadableStream, streamText } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { expect, test } from 'vitest'
import { budgetOf, OverBudget, openMeter, pricedModel } from './meter'

/** Estéfano pays for every call, so the limit has to hold when things go wrong too. */

const brokenOff = new MockLanguageModelV4({
  doGenerate: async () => {
    throw new Error('The connection broke off')
  },
})

type Part =
  Extract<
    Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream'],
    ReadableStream
  > extends ReadableStream<infer P>
    ? P
    : never
const streaming = (chunks: Part[]) =>
  new MockLanguageModelV4({
    doStream: async () => ({ stream: simulateReadableStream({ chunks, chunkDelayInMs: 5 }) }),
  })
const finishReason = { unified: 'stop', raw: undefined } as const
const tokens = (total: number | undefined) => ({
  total,
  noCache: total,
  cacheRead: 0,
  cacheWrite: 0,
})
const outputTokens = { total: 200, text: 200, reasoning: 0 }

test('a call that breaks off is charged the most it can cost, and an empty budget stops the next', async () => {
  const budget = budgetOf('0.0020')
  const meter = openMeter('gpt-6-luna', budget)
  const ask = () =>
    generateText({
      model: meter.metered(brokenOff),
      prompt: 'Who won?',
      maxOutputTokens: 3_000,
      maxRetries: 0,
    })

  await expect(ask()).rejects.toThrow('broke off')
  // 3,000 tokens out at $0.50 a million.
  expect(meter.total.usd).toBeGreaterThanOrEqual(0.0015)
  await expect(ask()).rejects.toThrow(OverBudget)
})

test('a streamed call costs what it used', async () => {
  const meter = openMeter('gpt-6-luna', budgetOf('0.0020'))
  const { stream } = streamText({
    model: meter.metered(
      streaming([
        { type: 'finish', finishReason, usage: { inputTokens: tokens(1_000), outputTokens } },
      ]),
    ),
    prompt: 'Who won?',
    maxOutputTokens: 3_000,
  })
  for await (const _ of stream);

  // 1,000 tokens in at $0.10 a million and 200 out at $0.50.
  expect(meter.total.usd).toBeCloseTo(0.0002, 8)
  expect(meter.total.calls).toBe(1)
})

test.each([
  // This is how the library ends a stream that OpenAI cut off.
  ['ends without a usage', false],
  ['is left by the visitor', true],
])('a stream that %s is charged the most it can cost', async (_, isLeft) => {
  const meter = openMeter('gpt-6-luna', budgetOf('0.0020'))
  const visitor = new AbortController()
  const { stream } = streamText({
    model: meter.metered(
      streaming([
        { type: 'text-start', id: 'a' },
        { type: 'text-delta', id: 'a', delta: 'Verstappen' },
        {
          type: 'finish',
          finishReason,
          usage: {
            inputTokens: tokens(undefined),
            outputTokens: { ...outputTokens, total: undefined },
          },
        },
      ]),
    ),
    prompt: 'Who won?',
    maxOutputTokens: 3_000,
    abortSignal: visitor.signal,
  })
  for await (const part of stream) if (isLeft && part.type === 'text-delta') visitor.abort()

  // 3,000 tokens out at $0.50 a million.
  expect(meter.total.usd).toBeGreaterThanOrEqual(0.0015)
  expect(meter.total.payers).toEqual({ unknown: 1 })
})

test('calls at the same moment cannot share the last of the budget', async () => {
  const budget = budgetOf('0.0040')
  let made = 0
  const slow = new MockLanguageModelV4({
    doGenerate: async () => {
      made++
      await new Promise((wait) => setTimeout(wait, 20))
      throw new Error('The connection broke off')
    },
  })
  const meter = openMeter('gpt-6-luna', budget)
  const ask = () =>
    generateText({
      model: meter.metered(slow),
      prompt: 'Who?',
      maxOutputTokens: 3_000,
      maxRetries: 0,
    })
  await Promise.allSettled(Array.from({ length: 10 }, ask))

  // Each may cost $0.0015 and a little, so two fit in $0.0040.
  expect(made).toBe(2)
  expect(meter.total.usd).toBeLessThanOrEqual(0.004)
})

test('rare letters count for all the tokens they can be', async () => {
  const meter = openMeter('gpt-6-luna', budgetOf('0.0020'))
  // 1,400 signs of four bytes: up to 5,600 tokens, $0.0007 on top of the $0.0015 for the answer.
  const prompt = '𒀀'.repeat(1_400)
  const ask = generateText({
    model: meter.metered(brokenOff),
    prompt,
    maxOutputTokens: 3_000,
    maxRetries: 0,
  })

  await expect(ask).rejects.toThrow(OverBudget)
})

test('a budget or a model we cannot count with is refused', () => {
  expect(() => budgetOf('0,30')).toThrow('0,30')
  expect(() => pricedModel('gpt-6-sol')).toThrow('gpt-6-sol')
})
