import { getFacts, ledToTheEndFrom } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import { useMemo } from 'react'
import { gapText } from '../ui'

/** What the race was about in one sentence, from the official result. */
export function openingOf(session: RaceSession, nameOf: (driver: string) => string) {
  const [first, second] = session.result
  const lap = ledToTheEndFrom(session)
  if (!first || !second) return null
  const { outcome } = getFacts(session, [first.driver, second.driver])
  const { wonBy } = outcome.values
  const stops = (outcome.found ? (outcome.tables.result ?? []) : []).map((row) =>
    row.stops?.is === 'count' ? row.stops.count : 0,
  )
  const [winner, runnerUp] = [nameOf(first.driver), nameOf(second.driver)]
  const by = wonBy?.is === 'time' ? ` by ${gapText(wonBy.ms)}` : ''
  const [more = 0, less = 0] = stops
  return {
    lap,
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
  }
}

export function EngineerPanel(props: { session: RaceSession; nameOf: (driver: string) => string }) {
  const { session, nameOf } = props
  const opening = useMemo(() => openingOf(session, nameOf), [session, nameOf])
  return (
    <section className="engineer" aria-label="Engineer">
      {opening && (
        <>
          <h2>{opening.title}</h2>
          <p className="quiet">{opening.text}</p>
        </>
      )}
    </section>
  )
}
