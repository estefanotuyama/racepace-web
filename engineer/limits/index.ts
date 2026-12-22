import { DurableObject } from 'cloudflare:workers'
import type { Env } from '../settings'

export { isOverBudget, openMeter } from './meter'

/** For the whole site, at full price, whoever pays. */
const DAY_USD = 0.15
/** The most one question may cost. A typical one costs a twentieth of it. */
export const QUESTION_USD = 0.01
/** Enough for two conversations. */
export const QUESTIONS_A_DAY = 20

/** Everything about today. Tomorrow starts with a new one, so nobody can be followed across days. */
type Day = {
  date: string
  /** Mixed into every visitor's code, so an address cannot be worked out from it. */
  salt: string
  spentUsd: number
  /** Questions being answered, at the most they can cost. One that never reports back stays here. */
  reservedUsd: Record<string, number>
  questions: Record<string, number>
}

export type Admission =
  | { isAdmitted: true; reservation: string }
  | { isAdmitted: false; because: 'visitor-limit' | 'budget-used' }

/** The one place that knows what was spent today. */
export const limitsOf = (env: Env) => env.LIMITS.get(env.LIMITS.idFromName('all'))

/** There is one of these. It handles requests one at a time, so nothing slips past together. */
export class Limits extends DurableObject<Env> {
  /** Asks for room for one question. It counts at its full price until `settle` says otherwise. */
  async admit(address: string): Promise<Admission> {
    const day = await this.today()
    const visitor = await codeOf(networkOf(address), day.salt)
    const asked = day.questions[visitor] ?? 0
    if (asked >= QUESTIONS_A_DAY) return { isAdmitted: false, because: 'visitor-limit' }
    if (usedUsd(day) + QUESTION_USD > DAY_USD) return { isAdmitted: false, because: 'budget-used' }
    const reservation = crypto.randomUUID()
    await this.ctx.storage.put<Day>('day', {
      ...day,
      reservedUsd: { ...day.reservedUsd, [reservation]: QUESTION_USD },
      questions: { ...day.questions, [visitor]: asked + 1 },
    })
    return { isAdmitted: true, reservation }
  }

  /** Replaces the reservation with what the question really cost. */
  async settle(reservation: string, usd: number): Promise<void> {
    const day = await this.today()
    const { [reservation]: _, ...reservedUsd } = day.reservedUsd
    await this.ctx.storage.put<Day>('day', { ...day, reservedUsd, spentUsd: day.spentUsd + usd })
  }

  private async today(): Promise<Day> {
    const date = new Date().toISOString().slice(0, 10)
    const day = await this.ctx.storage.get<Day>('day')
    if (day?.date === date) return day
    return { date, salt: crypto.randomUUID(), spentUsd: 0, reservedUsd: {}, questions: {} }
  }
}

const usedUsd = ({ spentUsd, reservedUsd }: Day) =>
  Object.values(reservedUsd).reduce((sum, usd) => sum + usd, spentUsd)

/** One connection has billions of IPv6 addresses, which all start with the same four groups. */
const networkOf = (address: string) =>
  address.includes(':') ? address.split(':').slice(0, 4).join(':') : address

async function codeOf(network: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(`${salt} ${network}`)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
