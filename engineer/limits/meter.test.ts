import { generateText } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'
import { expect, test } from 'vitest'
import { budgetOf, OverBudget, openMeter, pricedModel } from './meter'

/** Estéfano pays for every call, so the limit has to hold when things go wrong too. */

const brokenOff = new MockLanguageModelV4({
  doGenerate: async () => {
    throw new Error('The connection broke off')
  },
})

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
