import type { QualifyingSession } from '@racepace/core/session'
import { useState } from 'react'
import { lapTimeText } from '../ui'

type Props = {
  session: QualifyingSession
  /** The drivers whose laps are on screen. */
  compared: readonly string[]
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  onChoose: (driver: string) => void
}

const TABS = ['Result', 'Q1', 'Q2', 'Q3'] as const

/** Who qualified where, or the order of one part. Pressing a driver compares their lap. */
export function QualifyingList({ session, compared, colourOf, nameOf, onChoose }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Result')
  const part = TABS.indexOf(tab) - 1
  const lastPart = (driver: string) =>
    session.result
      .find((row) => row.driver === driver)
      ?.segmentsMs.findLastIndex((ms) => ms !== null) ?? -1
  const rows =
    part < 0
      ? session.result.map(({ driver, segmentsMs }) => ({
          driver,
          ms: segmentsMs.findLast((ms) => ms !== null) ?? null,
        }))
      : session.result
          .map(({ driver, segmentsMs }) => ({ driver, ms: segmentsMs[part] ?? null }))
          .filter((row) => row.ms !== null)
          .sort((x, y) => (x.ms ?? 0) - (y.ms ?? 0))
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
        {rows.map(({ driver, ms }, i) => {
          const went = lastPart(driver)
          const before = rows[i - 1]
          const isCut = part < 0 && before && lastPart(before.driver) > went && went >= 0
          return (
            <li key={driver}>
              {isCut && <p className="list-note list-cut">Out in Q{went + 1}</p>}
              <button
                type="button"
                className={ms === null ? 'row row-out' : 'row'}
                aria-pressed={compared.includes(driver)}
                disabled={ms === null}
                onClick={() => onChoose(driver)}
              >
                <span className="row-place">{i + 1}</span>
                <span className="row-team" style={{ background: colourOf(driver) }} />
                <span className="row-code">{driver}</span>
                <span className="row-name">{nameOf(driver)}</span>
                <span className="row-value">{ms === null ? 'No time' : lapTimeText(ms)}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
