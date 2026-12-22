import { type LanguageModelMiddleware, wrapLanguageModel } from 'ai'
import type { ModelName } from '../agent'

/** Dollars per million tokens, checked on 2026-12-22. New input is also written to the cache. */
const PRICES: Record<
  ModelName,
  { input: number; cached: number; cacheWrite: number; output: number }
> = {
  'gpt-6-luna': { input: 0.1, cached: 0.01, cacheWrite: 0.125, output: 0.5 },
  'gpt-5.6-luna': { input: 0.2, cached: 0.02, cacheWrite: 0.25, output: 1.2 },
}

export type Spending = {
  usd: number
  calls: number
  inputTokens: number
  cachedTokens: number
  outputTokens: number
  /** Who OpenAI says paid for each call. `openai` seems to mean the free shared tokens. */
  payers: Record<string, number>
}

export class OverBudget extends Error {}

/** The library wraps an error when it gives up retrying. */
export function isOverBudget(error: unknown): boolean {
  if (error instanceof OverBudget) return true
  const last = error instanceof Error && 'lastError' in error ? error.lastError : undefined
  return last !== undefined && isOverBudget(last)
}

/** What one question, or a whole eval run, may still spend. Every meter of the run draws from it. */
export type Budget = { leftUsd: number }

/** Only models with a price can be used, or their cost would go unseen. */
export function pricedModel(name: string): ModelName {
  const known = Object.keys(PRICES).find((model): model is ModelName => model === name)
  if (!known) throw new Error(`There is no price for ${name}`)
  return known
}

/** `0,30` is not a number, and a budget that is not a number never runs out. */
export function budgetOf(dollars: string): Budget {
  const leftUsd = Number(dollars)
  if (!(leftUsd > 0)) throw new Error(`${dollars} is not a budget in dollars`)
  return { leftUsd }
}

/**
 * Counts what every call costs at full price, free or not. A call that could go over the budget is
 * refused before it is made.
 */
export function openMeter(name: ModelName, budget: Budget) {
  const price = PRICES[name]
  const total: Spending = {
    usd: 0,
    calls: 0,
    inputTokens: 0,
    cachedTokens: 0,
    outputTokens: 0,
    payers: {},
  }
  const middleware: LanguageModelMiddleware = {
    specificationVersion: 'v4',
    wrapGenerate: async ({ doGenerate, params }) => {
      // A token is never shorter than a byte, so this cannot be too low, whatever somebody writes.
      const sent = JSON.stringify([params.prompt, params.tools, params.responseFormat])
      const input = new TextEncoder().encode(sent).length
      const most = (input * price.cacheWrite + (params.maxOutputTokens ?? 0) * price.output) / 1e6
      if (most > budget.leftUsd) throw new OverBudget('The next call could go over the budget')
      // Taken before the call and corrected after it, so calls at the same moment cannot share it.
      budget.leftUsd -= most
      // A call that breaks off may still be billed, and nobody says how much. It stays at the most.
      const result = await Promise.resolve(doGenerate()).catch((error: unknown) => {
        total.usd += most
        total.calls += 1
        total.payers.unknown = (total.payers.unknown ?? 0) + 1
        throw error
      })
      const read = result.usage.inputTokens.total ?? 0
      const cached = result.usage.inputTokens.cacheRead ?? 0
      const written = result.usage.inputTokens.cacheWrite ?? 0
      const output = result.usage.outputTokens.total ?? 0
      const usd =
        ((read - cached - written) * price.input +
          cached * price.cached +
          written * price.cacheWrite +
          output * price.output) /
        1e6
      budget.leftUsd += most - usd
      total.usd += usd
      total.calls += 1
      total.inputTokens += read
      total.cachedTokens += cached
      total.outputTokens += output
      const payer = payerOf(result.response?.body)
      total.payers[payer] = (total.payers[payer] ?? 0) + 1
      return result
    },
  }
  return {
    total,
    /** The same model, with every call counted. */
    metered: (model: Parameters<typeof wrapLanguageModel>[0]['model']) =>
      wrapLanguageModel({ model, middleware }),
  }
}

function payerOf(body: unknown): string {
  const { billing } = (body ?? {}) as { billing?: { payer?: string } }
  return billing?.payer ?? 'unknown'
}
