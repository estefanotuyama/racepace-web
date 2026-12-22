import { getFacts, ledToTheEndFrom } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import { gapText } from '../ui'

export type Opening = { title: string; text: string; lap: number; questions: string[] }

/** What the race was about, from the official result, and what one could ask about it. */
export function openingOf(session: RaceSession, nameOf: (driver: string) => string): Opening {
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
