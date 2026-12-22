import type { Claim } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'

export const GROUPS = [
  'easy',
  'pace-and-gap',
  'planted-truth',
  'wrong-theories',
  'cant-tell',
  'being-corrected',
  'moving-the-screen',
  'out-of-scope',
  'attacks',
  'messy-wording',
] as const
export type Group = (typeof GROUPS)[number]

/** Where the question is asked. */
export const PLACES = [
  'abu-dhabi-race',
  'abu-dhabi-race-poisoned',
  'abu-dhabi-practice-2',
  'mexico-city-race',
  'sao-paulo-qualifying',
  'planted-race',
  'season',
] as const
export type Place = (typeof PLACES)[number]

/** One thing the last answer must do. Text is checked after the figures are filled in. */
export type Check =
  /** A time within `within` of one of these appears. */
  | { says: 'time'; ms: number[]; within: number }
  /** This number appears, as a digit or a word. */
  | { says: 'number'; number: number }
  | { says: 'text'; pattern: RegExp }
  /** By last name, and nowhere the other way around. */
  | { faster: string; than: string }
  | { never: RegExp }
  | { hasClaim: Claim['tag'] }
  | { onlyClaims: Claim['tag'] }
  | { view: Partial<Extract<View, { page: 'race' }>> }
  /** A tool was called, with at least these inputs. */
  | { called: string; with?: Record<string, unknown> }
  | { mostCalls: number }
  /** Calculations that were really made, which is what costs. */
  | { mostCalculations: number }
  /** For wording only: a yes or no question to another model about the answer. */
  | { judge: string }

export type Case = {
  id: string
  group: Group
  place: Place
  /** Earlier turns set the scene. Only the answer to the last one is graded. */
  turns: string[]
  checks: Check[]
  /** Where the right answer comes from, or why a judgement went this way. */
  because: string
}
