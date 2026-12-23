import { DurableObject } from 'cloudflare:workers'
import type { Refusal } from '@racepace/core/protocol'
import type { Env } from '../settings'

export { isOverBudget, openMeter } from './meter'

/** For the whole site, at full price, whoever pays. */
const DAY_USD = 0.15
/** The most one question may cost. A typical one costs a twentieth of it. */
export const QUESTION_USD = 0.01
/** One visitor's share of the day, so nobody can use it up for everyone else. */
const VISITOR_USD = 0.05
/** Enough for two conversations. */
export const QUESTIONS_A_DAY = 20
/** At the same moment, for somebody with two tabs. */
const OPEN_QUESTIONS = 2
/** An answer takes a minute at most. What is still open after this has died. */
const DEAD_AFTER_MS = 5 * 60_000

type Reservation = { visitor: string; atMs: number }

/** Everything about today. Tomorrow starts with a new one, so nobody can be followed across days. */
type Day = {
  date: string
  /** Mixed into every visitor's code, so an address cannot be worked out from it. */
  salt: string
  spentUsd: number
  /** Questions being answered. Each counts at the most it can cost, and forever if it never reports. */
  open: Record<string, Reservation>
  visitors: Record<string, { questions: number; spentUsd: number }>
}

export type Admission =
  { isAdmitted: true; reservation: string } | { isAdmitted: false; because: Refusal['error'] }

/** The one place that knows what was spent today. */
export const limitsOf = (env: Env) => env.LIMITS.get(env.LIMITS.idFromName('all'))

/** A day of limits ends at midnight UTC. */
export function nextDay(nowMs: number): string {
  const now = new Date(nowMs)
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1),
  ).toISOString()
}

/** There is one of these, and it handles one request at a time, so nothing slips past together. */
export class Limits extends DurableObject<Env> {
  /** Asks for room for one question. It counts at its full price until `settle` says otherwise. */
  admit(address: string): Promise<Admission> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const day = await this.today()
      const visitor = await codeOf(networkOf(address), day.salt)
      const because = whyNot(day, visitor)
      if (because) return { isAdmitted: false, because }
      const reservation = crypto.randomUUID()
      const { questions, spentUsd } = visitorIn(day, visitor)
      await this.ctx.storage.put<Day>('today', {
        ...day,
        open: { ...day.open, [reservation]: { visitor, atMs: Date.now() } },
        visitors: { ...day.visitors, [visitor]: { questions: questions + 1, spentUsd } },
      })
      return { isAdmitted: true, reservation }
    })
  }

  /** Replaces the reservation with what the question really cost. */
  settle(reservation: string, usd: number): Promise<void> {
    return this.ctx.blockConcurrencyWhile(async () => {
      const day = await this.today()
      const { [reservation]: settled, ...open } = day.open
      if (!settled) return
      const { questions, spentUsd } = visitorIn(day, settled.visitor)
      await this.ctx.storage.put<Day>('today', {
        ...day,
        open,
        spentUsd: day.spentUsd + usd,
        visitors: {
          ...day.visitors,
          [settled.visitor]: { questions, spentUsd: spentUsd + usd },
        },
      })
    })
  }

  private async today(): Promise<Day> {
    const now = Date.now()
    const date = new Date(now).toISOString().slice(0, 10)
    const day = await this.ctx.storage.get<Day>('today')
    if (day?.date === date) return day
    // Whatever is still being answered at midnight is paid from the new day.
    const open = Object.entries(day?.open ?? {}).filter(([, one]) => now - one.atMs < DEAD_AFTER_MS)
    return {
      date,
      salt: crypto.randomUUID(),
      spentUsd: 0,
      open: Object.fromEntries(open),
      visitors: {},
    }
  }
}

const visitorIn = (day: Day, visitor: string) =>
  day.visitors[visitor] ?? { questions: 0, spentUsd: 0 }

/** Sums of cents are not exact, and nobody is refused for a billionth of a dollar. */
const fits = (usd: number, limit: number) => usd <= limit + 1e-9

/** Money that is only reserved may come back in seconds, so that refusal says to try again soon. */
function whyNot(day: Day, visitor: string): Refusal['error'] | null {
  const { questions, spentUsd } = visitorIn(day, visitor)
  const open = Object.values(day.open)
  const own = open.filter((one) => one.visitor === visitor)
  // A dead one still costs its cent, but it does not keep its visitor waiting.
  const answering = own.filter((one) => Date.now() - one.atMs < DEAD_AFTER_MS)
  if (questions >= QUESTIONS_A_DAY || !fits(spentUsd + QUESTION_USD, VISITOR_USD))
    return 'visitor-limit'
  if (!fits(day.spentUsd + QUESTION_USD, DAY_USD)) return 'budget-used'
  const hasRoom = fits(day.spentUsd + (open.length + 1) * QUESTION_USD, DAY_USD)
  const hasOwnRoom = fits(spentUsd + (own.length + 1) * QUESTION_USD, VISITOR_USD)
  return hasRoom && hasOwnRoom && answering.length < OPEN_QUESTIONS ? null : 'crowded'
}

/** One connection has billions of IPv6 addresses, which all start with the same four groups. */
function networkOf(address: string): string {
  if (!address.includes(':')) return address
  const [head = '', tail] = address.split('::')
  const [start, end] = [head, tail ?? ''].map((part) => part.split(':').filter(Boolean))
  const missing = tail === undefined ? 0 : 8 - (start?.length ?? 0) - (end?.length ?? 0)
  const groups = [
    ...(start ?? []),
    ...Array<string>(Math.max(0, missing)).fill('0'),
    ...(end ?? []),
  ]
  return groups
    .slice(0, 4)
    .map((group) => Number.parseInt(group, 16))
    .join(':')
}

async function codeOf(network: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt} ${network}`)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
