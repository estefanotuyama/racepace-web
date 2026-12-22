import { env } from 'cloudflare:workers'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { Env } from '../settings'
import { type limitsOf, QUESTIONS_A_DAY } from './index'

const { LIMITS } = env as unknown as Env
/** Every test has its own site with a full budget. */
let limits: ReturnType<typeof limitsOf>
beforeEach(() => {
  limits = LIMITS.get(LIMITS.newUniqueId())
})
afterEach(() => {
  vi.useRealTimers()
})

const visitor = (n: number) => `192.0.2.${n}`
const reservations = (all: Awaited<ReturnType<typeof limits.admit>>[]) =>
  all.flatMap((one) => (one.isAdmitted ? [one.reservation] : []))
const everybody = (from: number, to: number) =>
  Promise.all(Array.from({ length: to - from }, (_, i) => limits.admit(visitor(from + i))))

test('questions that arrive together cannot spend more than the day has', async () => {
  const all = await everybody(0, 40)
  const admitted = reservations(all)

  // $0.15 a day, and each may cost a cent until it is known. That money may come back.
  expect(admitted).toHaveLength(15)
  expect(all.find((one) => !one.isAdmitted)).toEqual({ isAdmitted: false, because: 'crowded' })

  // Two report what they cost. The room they gave back lets one more in, and the others still count.
  await limits.settle(admitted[0] ?? '', 0.0004)
  await limits.settle(admitted[1] ?? '', 0.0004)
  const [last = ''] = reservations(await everybody(50, 53))
  expect(reservations(await everybody(53, 56))).toHaveLength(0)

  // The rest cost all they could, so the day is over.
  for (const one of [...admitted.slice(2), last]) await limits.settle(one, 0.01)
  expect(await limits.admit(visitor(60))).toEqual({ isAdmitted: false, because: 'budget-used' })
})

test('midnight does not hand out money that is still being spent', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-22T23:59:55Z'), toFake: ['Date'] })
  expect(reservations(await everybody(0, 15))).toHaveLength(15)
  vi.setSystemTime(new Date('2026-12-23T00:00:01Z'))
  expect(reservations(await everybody(20, 35))).toHaveLength(0)

  // Ten minutes later they are surely over, but the new day cannot know what they cost.
  vi.setSystemTime(new Date('2026-12-24T00:10:00Z'))
  expect(reservations(await everybody(20, 35))).toHaveLength(15)
})

test('answers that died do not lock their visitor out', async () => {
  vi.useFakeTimers({ now: new Date('2026-12-22T08:00:00Z'), toFake: ['Date'] })
  await limits.admit(visitor(1))
  await limits.admit(visitor(1))
  expect(await limits.admit(visitor(1))).toEqual({ isAdmitted: false, because: 'crowded' })

  vi.setSystemTime(new Date('2026-12-22T08:06:00Z'))
  expect((await limits.admit(visitor(1))).isAdmitted).toBe(true)
})

test('one visitor cannot use up the day for the others', async () => {
  const together = await Promise.all(Array.from({ length: 5 }, () => limits.admit(visitor(1))))
  expect(reservations(together)).toHaveLength(2)

  for (const one of reservations(together)) await limits.settle(one, 0.01)
  for (let i = 0; i < 5; i++) {
    const [next] = reservations([await limits.admit(visitor(1))])
    if (next) await limits.settle(next, 0.01)
  }
  // Five expensive questions are a visitor's share. Everybody else goes on.
  expect(await limits.admit(visitor(1))).toEqual({ isAdmitted: false, because: 'visitor-limit' })
  expect(reservations(await everybody(2, 12))).toHaveLength(10)
})

test.each([
  ['2001:db8:1:2::', '2001:db8:1:3::1'],
  ['2a0e:1234::', '2a0e:1235::1'],
])(
  'a visitor has a number of questions a day, from any address of the line %s',
  async (line, other) => {
    const ask = async (address: string) => {
      const admission = await limits.admit(address)
      if (admission.isAdmitted) await limits.settle(admission.reservation, 0)
      return admission
    }
    for (let i = 1; i <= QUESTIONS_A_DAY; i++) await ask(`${line}${i}`)

    expect(await ask(`${line}ffff`)).toEqual({ isAdmitted: false, because: 'visitor-limit' })
    expect((await ask(other)).isAdmitted).toBe(true)
  },
)
