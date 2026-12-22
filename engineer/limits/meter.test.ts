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

test('a budget or a model we cannot count with is refused', () => {
  expect(() => budgetOf('0,30')).toThrow('0,30')
  expect(() => pricedModel('gpt-6-sol')).toThrow('gpt-6-sol')
})
