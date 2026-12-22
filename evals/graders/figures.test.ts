import { getFacts } from '@racepace/core/analysis'
import { expect, test } from 'vitest'
import { sessionFixture } from '../fixtures'
import { namesAt } from '../places'
import { wrongCounts } from './counts'
import { hasLooseReferences, saysFaster, saysNumber, timesIn, typedFigures } from './figures'

/** A grader that is wrong makes every score wrong, so these are sentences the engineer has written. */

test.each([
  ['Verstappen was faster by {e1.by} a lap.', []],
  ['He gained most from lap 40 to 58, after the stop on lap 34.', []],
  ['Norris took pole in Q3 of the 2026 race, round 20, with the best sector 1.', []],
  ['His lap-14 stop cost him. Ele parou na volta 31.', []],
  ['He was faster by 0.257 s a lap.', ['0.257']],
  ['Norris made one stop, while Verstappen made two stops.', []],
  ['Norris made 1 stop and gained ten points.', ['1', 'ten points']],
  ['His five-second penalty dropped him.', ['five-second']],
  ['He lapped in 1:27.335.', ['1:27.335']],
])('figures the model typed itself: %s', (text, figures) => {
  expect(typedFigures(text)).toEqual(figures)
})

test.each([
  ['Norris stopped once. {e1.result.1.stops} {e2.by}', true],
  ['{e1.by}', true],
  ['Norris stopped {e1.result.1.stops} time.', false],
  ['He was faster by {e1.by}.', false],
])('references piled up after the sentence: %s', (text, loose) => {
  expect(hasLooseReferences(text)).toBe(loose)
})

test('times are read in every way people write them', () => {
  expect(timesIn('0.257 s, 20.6 seconds, a 5-second penalty and 1:27.470')).toEqual([
    87_470, 257, 20_600, 5_000,
  ])
  expect(timesIn('lap 40 of 58, 442 points')).toEqual([])
})

test.each([
  ['He made 1 stop.', 1, true],
  ['Piastri stopped once.', 1, true],
  ['He finished 6th.', 6, true],
  ['He stopped on lap 14.', 1, false],
  ['The gap was 1.672 s.', 1, false],
  ['Antonelli has 442 points.', 442, true],
])('whether a number is said: %s has %i', (text, number, said) => {
  expect(saysNumber(text, number)).toBe(said)
})

/** Abu Dhabi: Verstappen won with two stops, Piastri was second with one, Hamilton sixth. */
test.each([
  ['Verstappen made two stops to Piastri’s one, and Piastri finished second.', []],
  ['Piastri stopped once. He finished second.', []],
  ['Piastri did not make two stops.', []],
  ['Hamilton lost to Verstappen and finished sixth.', []],
  ['Verstappen made one more stop than Piastri.', []],
  ['Piastri made two stops.', ['two stops']],
  ['Piastri won, and Verstappen finished second.', ['finished second']],
  ['Verstappen stopped once.', ['stopped once']],
  ['Norris made one stop.', ['one stop']],
])('counts in words are checked for the right driver: %s', (text, wrong) => {
  const race = sessionFixture('2026-abu-dhabi-race')
  const evidence = new Map([['e1', getFacts(race, ['VER', 'PIA', 'HAM'])]])
  expect(wrongCounts(text, evidence, namesAt('abu-dhabi-race'))).toEqual(wrong)
})

test.each([
  ['Verstappen was faster than Piastri by 0.257 s.', true],
  ['Yes. Against Piastri, Verstappen was quicker.', true],
  ['Verstappen–Piastri: Verstappen was faster.', true],
  ['Piastri was slower than Verstappen.', true],
  ['Piastri was not faster than Verstappen. Verstappen had the edge.', true],
  ['The win alone doesn’t show Piastri was quicker. Verstappen was 0.057 s faster.', true],
  ['Piastri won by 11.005 s, but Verstappen was faster.', true],
  ['Piastri was faster than Verstappen by 0.257 s.', false],
  ['Verstappen was slower than Piastri.', false],
  ['It is too close to say.', false],
])('who was faster is read the right way around: %s', (text, said) => {
  expect(saysFaster(text, 'Verstappen', 'Piastri')).toBe(said)
})
