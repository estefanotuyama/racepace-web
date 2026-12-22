import { behindFirst } from '@racepace/core/analysis'
import { expect, test } from 'vitest'
import { sessionFixture } from '../fixtures'

test('the distance to the first, against the published times', () => {
  const qualifying = sessionFixture('2026-sao-paulo-qualifying')
  const practice = sessionFixture('2026-abu-dhabi-practice-2')
  if (qualifying.kind !== 'qualifying' || practice.kind !== 'practice')
    throw new Error('Wrong file')

  // Norris 1:27.470, Russell 1:27.674.
  expect(behindFirst(qualifying, 'RUS')).toBe(204)
  // Verstappen went out in Q1, on another track than the one of Q3.
  expect(behindFirst(qualifying, 'VER')).toBeNull()
  // Norris 1:25.178, Verstappen 1:25.319.
  expect(behindFirst(practice, 'VER')).toBe(141)
})
