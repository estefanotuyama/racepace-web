import { orderInPart, partReached } from '@racepace/core/analysis'
import type { QualifyingSession } from '@racepace/core/session'
import { useState } from 'react'
import { lapTimeText } from '../ui'

type Props = {
  session: QualifyingSession
  /** The drivers whose laps are compared. One of them can still be missing. */
  chosen: readonly string[]
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  onPress: (driver: string) => void
}

const TABS = ['Result', 'Q1', 'Q2', 'Q3'] as const
const PARTS = { Q1: 1, Q2: 2, Q3: 3 } as const

/** Who qualified where, or the order of one part. Pressing a driver adds or takes out their lap. */
export function QualifyingList({ session, chosen, colourOf, nameOf, onPress }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Result')
  const rows =
    tab === 'Result'
      ? session.result.map(({ driver, segmentsMs }) => ({
          driver,
          timeMs: segmentsMs.findLast((ms) => ms !== null) ?? null,
        }))
      : orderInPart(session, PARTS[tab])
  const ranked = new Set(session.result.map((row) => row.driver))
  const unplaced = session.entries.filter(({ driver }) => !ranked.has(driver))
  return (
    <section className="standings" aria-label="Qualifying">
      <div className="tabs">
        {TABS.map((one) => (
          <button key={one} type="button" aria-pressed={tab === one} onClick={() => setTab(one)}>
            {one}
          </button>
        ))}
      </div>
      <ol>
        {rows.map(({ driver, timeMs }, i) => {
          const reached = partReached(session, driver)
          const before = rows[i - 1]
          const went = before && partReached(session, before.driver)
          // Later than the driver before: placed last, because the times were taken away.
          const head =
            tab !== 'Result' || !went || went === reached
              ? null
              : went > reached
                ? `Out in Q${reached}`
                : 'Lost their times'
          return (
            <li key={driver}>
              {head && <p className="list-note list-cut">{head}</p>}
              <button
                type="button"
                className={timeMs === null ? 'row row-out' : 'row'}
                aria-pressed={chosen.includes(driver)}
                disabled={timeMs === null}
                onClick={() => onPress(driver)}
              >
                <span className="row-place">{i + 1}</span>
                <span className="row-team" style={{ background: colourOf(driver) }} />
                <span className="row-code">{driver}</span>
                <span className="row-name">{nameOf(driver)}</span>
                <span className="row-value">
                  {timeMs === null ? 'No time' : lapTimeText(timeMs)}
                </span>
              </button>
            </li>
          )
        })}
        {tab === 'Result' &&
          unplaced.map(({ driver }, i) => (
            <li key={driver}>
              {i === 0 && <p className="list-note list-cut">No official place</p>}
              <span className="row row-out">
                <span className="row-place" />
                <span className="row-team" style={{ background: colourOf(driver) }} />
                <span className="row-code">{driver}</span>
                <span className="row-name">{nameOf(driver)}</span>
                <span className="row-value">No time</span>
              </span>
            </li>
          ))}
      </ol>
    </section>
  )
}
