import { env } from 'cloudflare:workers'
import { expect, test } from 'vitest'
import type { Env } from '../settings'
import { limitsOf, QUESTIONS_A_DAY } from './index'

const limits = limitsOf(env as unknown as Env)
const visitor = (n: number) => `192.0.2.${n}`

test('questions that arrive together cannot spend more than the day has', async () => {
  const all = await Promise.all(Array.from({ length: 40 }, (_, i) => limits.admit(visitor(i))))
  const admitted = all.flatMap((one) => (one.isAdmitted ? [one.reservation] : []))

  // $0.15 a day, and each may cost a cent until it is known.
  expect(admitted).toHaveLength(15)
  expect(all.find((one) => !one.isAdmitted)).toEqual({ isAdmitted: false, because: 'budget-used' })

  // Two report what they cost. The room they gave back lets one more in, and the others still count.
  await limits.settle(admitted[0] ?? '', 0.0004)
  await limits.settle(admitted[1] ?? '', 0.0004)
  expect((await limits.admit(visitor(50))).isAdmitted).toBe(true)
  expect((await limits.admit(visitor(51))).isAdmitted).toBe(false)
  for (const reservation of admitted.slice(2)) await limits.settle(reservation, 0)
})

test('one visitor has a number of questions a day, also from another address of the same line', async () => {
  const ask = async (address: string) => {
    const admission = await limits.admit(address)
    if (admission.isAdmitted) await limits.settle(admission.reservation, 0)
    return admission
  }
  for (let i = 0; i < QUESTIONS_A_DAY; i++) await ask(`2001:db8:1:2::${i}`)

  expect(await ask('2001:db8:1:2::ffff')).toEqual({ isAdmitted: false, because: 'visitor-limit' })
  expect((await ask('2001:db8:1:3::1')).isAdmitted).toBe(true)
})
