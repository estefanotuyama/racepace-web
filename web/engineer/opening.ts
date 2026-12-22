import { getFacts, ledToTheEndFrom, seasonStory } from '@racepace/core/analysis'
import type { RaceSession, Season } from '@racepace/core/session'
import { gapText } from '../ui'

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
    lap: lap === 1 ? session.lapsPlanned : lap,
    title:
      more === less + 1
        ? `${winner} stopped once more than ${runnerUp} and still won${by}`
        : more + 1 === less
          ? `${winner} stopped once less than ${runnerUp} and won${by}`
          : `${winner} beat ${runnerUp}${by}`,
    text:
      lap === 1
        ? `${winner} led every lap.`
        : `${winner} took the lead for good on lap ${lap}, the moment on screen now.`,
    questions: [
      `Where did ${winner} win it?`,
      `Was ${winner} just faster than ${runnerUp}?`,
      punished
        ? `Did ${nameOf(punished.driver)}’s penalty matter?`
        : 'Who had the best pace at the end?',
    ],
  }
}

/** How the title was won, and what one could ask about the year. */
export function seasonOpening(season: Season, nameOf: (name: string) => string): Opening {
  const last = season.weekends.at(-1)
  const [first, second] = last?.drivers ?? []
  const [, , third, fourth] = last?.teams ?? []
  if (!last || !first || !second) throw new Error('A season needs two drivers')
  const { settledAt, settledInRound } = seasonStory(season, 'drivers', [
    first.driver,
    second.driver,
  ]).outcome.values
  const [champion, rival] = [nameOf(first.driver), nameOf(second.driver)]
  const isSettled = settledAt?.is === 'name' && settledInRound?.is === 'name'
  return {
    title: isSettled ? `${champion} won the title` : `${champion} leads ${rival}`,
    text: isSettled
      ? `It was settled at the ${settledAt.name}, round ${settledInRound.name} of ${season.weekends.length}. ${rival} came second, with ${second.points} points to ${first.points}.`
      : `${first.points} points to ${second.points} after round ${last.round}.`,
    questions: [
      `When was ${champion} sure of the title?`,
      `Did ${rival} ever lead?`,
      ...(third && fourth
        ? [`Who won the fight between ${nameOf(third.team)} and ${nameOf(fourth.team)}?`]
        : []),
    ],
  }
}
