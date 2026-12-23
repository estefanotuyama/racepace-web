import {
  behindFirst,
  getFacts,
  ledToTheEndFrom,
  longRuns,
  seasonStory,
} from '@racepace/core/analysis'
import type {
  PracticeSession,
  QualifyingSession,
  RaceSession,
  Season,
} from '@racepace/core/session'
import { gapText, lapTimeText } from '../ui'

export type Opening = { title: string; text: string; questions: string[] }

/** What the race was about, from the official result, and what one could ask about it. */
export function openingOf(
  session: RaceSession,
  nameOf: (driver: string) => string,
): Opening & { lap: number } {
  const [first, second] = session.result
  if (!first || !second) throw new Error('A race needs two drivers')
  const { outcome } = getFacts(session, [first.driver, second.driver])
  const { wonBy } = outcome.values
  const [more = 0, less = 0] = (outcome.found ? (outcome.tables.result ?? []) : []).map((row) =>
    row.stops?.is === 'count' ? row.stops.count : 0,
  )
  const [winner, runnerUp] = [nameOf(first.driver), nameOf(second.driver)]
  const by = wonBy?.is === 'time' ? ` by ${gapText(wonBy.ms)}` : ''
  const lap = ledToTheEndFrom(session)
  const punished = session.result.find((row) => row.position <= 10 && row.penaltyMs)
  return {
    lap: lap === null || lap === 1 ? session.lapsPlanned : lap,
    title:
      more === less + 1
        ? `${winner} stopped once more than ${runnerUp} and still won${by}`
        : more + 1 === less
          ? `${winner} stopped once less than ${runnerUp} and won${by}`
          : `${winner} beat ${runnerUp}${by}`,
    text:
      lap === null
        ? 'Press play, or drag along the chart to any moment.'
        : lap === 1
          ? `${winner} led every lap.`
          : `${winner} took the lead for good on lap ${lap}.`,
    questions: [
      `Where did ${winner} win it?`,
      `Was ${winner} just faster than ${runnerUp}?`,
      punished
        ? `Did ${nameOf(punished.driver)}’s penalty matter?`
        : 'Who had the best pace at the end?',
    ],
  }
}

/** How the title was won, and what one could ask about that year. */
export function seasonOpening(season: Season, nameOf: (name: string) => string): Opening {
  const last = season.weekends.at(-1)
  const [first, second] = last?.drivers ?? []
  if (!last || !first || !second) throw new Error('A season needs two drivers')
  const { settledAt, settledInRound } = seasonStory(season, 'drivers', [
    first.driver,
    second.driver,
  ]).outcome.values
  const [champion, rival] = [nameOf(first.driver), nameOf(second.driver)]
  const isSettled = settledAt?.is === 'name' && settledInRound?.is === 'name'
  const overtaken = season.weekends
    .map((weekend) => weekend.drivers[0]?.driver)
    .findLast((leader) => leader && leader !== first.driver)
  const [driver, chaser] = closest(last.drivers.slice(1, 10))
  const [team, challenger] = closest(last.teams.slice(0, 4))
  return {
    title: isSettled ? `${champion} won the title` : `${champion} leads ${rival}`,
    text: isSettled
      ? `It was settled at the ${settledAt.name}, round ${settledInRound.name} of ${season.weekends.length}. ${rival} came second, with ${second.points} points to ${first.points}.`
      : `${first.points} points to ${second.points} after round ${last.round}.`,
    questions: [
      overtaken
        ? `When did ${champion} pass ${nameOf(overtaken)} for good?`
        : `Did ${rival} ever lead?`,
      ...(driver && chaser
        ? [`Was ${nameOf(driver.driver)} ahead of ${nameOf(chaser.driver)} all year?`]
        : []),
      ...(team && challenger
        ? [`Who won the fight between ${nameOf(team.team)} and ${nameOf(challenger.team)}?`]
        : []),
    ],
  }
}

/** The two neighbours in the standings with the fewest points between them. */
function closest<T extends { points: number }>(standings: readonly T[]): readonly T[] {
  const pairs = standings.flatMap((ahead, place) => {
    const behind = standings[place + 1]
    return behind ? [[ahead, behind] as const] : []
  })
  const gap = ([ahead, behind]: readonly [T, T]) => ahead.points - behind.points
  return pairs.toSorted((one, other) => gap(one) - gap(other))[0] ?? []
}

/** Who took pole, and what one could ask about it. */
export function qualifyingOpening(
  session: QualifyingSession,
  nameOf: (driver: string) => string,
): Opening {
  const [first, second] = session.result
  if (!first || !second) throw new Error('Qualifying needs two drivers')
  const pole = first.segmentsMs[2]
  const margin = behindFirst(session, second.driver)
  const [winner, runnerUp] = [nameOf(first.driver), nameOf(second.driver)]
  return {
    title: `${winner} took pole${margin === null ? '' : ` by ${(margin / 1000).toFixed(3)} s`}`,
    text: `${pole != null ? `The lap was ${lapTimeText(pole)}. ` : ''}${runnerUp} was second.`,
    questions: [
      `Where did ${winner} find the time?`,
      `How much did ${winner} improve from Q2 to Q3?`,
      `Where was ${runnerUp} faster?`,
    ],
  }
}

/** The best long run, and what nobody can know about it. */
export function practiceOpening(
  session: PracticeSession,
  nameOf: (driver: string) => string,
): Opening {
  const { outcome } = longRuns(session, null)
  const [best] = outcome.found ? (outcome.tables.runs ?? []) : []
  const fastest = session.result[0]
  const { driver, tyre, laps, median } = best ?? {}
  const hasRun = driver?.is === 'driver' && laps?.is === 'count' && median?.is === 'time'
  return {
    title: hasRun
      ? `${nameOf(driver.driver)} had the best long run`
      : `${fastest ? nameOf(fastest.driver) : 'Nobody'} was fastest`,
    text: hasRun
      ? `A typical lap of ${lapTimeText(median.ms)} over ${laps.count} laps${tyre?.is === 'name' ? ` on ${tyre.name}s` : ''}. Nobody outside the teams knows how much fuel each car carried, and that can be worth more than these gaps.`
      : 'Nobody drove enough steady laps in a row to compare race pace.',
    questions: [
      'Who looked best on the long runs?',
      'Who was closest on the same tyre?',
      'Who set the best single lap?',
    ],
  }
}
