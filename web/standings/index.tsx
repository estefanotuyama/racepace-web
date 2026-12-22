import { type OrderRow, orderAfterLap, typicalPace } from '@racepace/core/analysis'
import type { RaceSession, Season } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import { type ReactNode, useMemo, useState } from 'react'
import { gapText, lapTimeText, Tyre } from '../ui'
import type { RaceView } from '../view'

export { QualifyingList } from './QualifyingList'
export { SeasonList, standingsOf } from './SeasonList'

type Props = {
  season: Season
  session: RaceSession
  view: RaceView
  /** The lap the replay is on. */
  lap: number
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
}

const TABS = { result: 'Result', order: 'Order', pace: 'Pace', points: 'Points' } as const

/** Everyone in the race. Pressing a driver compares them with the first one. */
export function Standings(props: Props) {
  const { view, send } = props
  return (
    <section className="standings" aria-label="Standings">
      <div className="tabs">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((tab) => (
          <button
            key={tab}
            type="button"
            aria-pressed={view.tab === tab}
            onClick={() => send({ do: 'show-tab', tab })}
          >
            {TABS[tab]}
          </button>
        ))}
      </div>
      {view.tab === 'result' && <Result {...props} />}
      {view.tab === 'order' && <Order {...props} />}
      {view.tab === 'pace' && <Pace {...props} />}
      {view.tab === 'points' && <Points {...props} />}
    </section>
  )
}

type RowProps = Pick<Props, 'view' | 'colourOf' | 'nameOf' | 'send'> & {
  place: ReactNode
  driver: string
  note?: ReactNode
  isOut?: boolean
  children: ReactNode
}

function Row({ view, colourOf, nameOf, send, place, driver, note, isOut, children }: RowProps) {
  const [first] = view.pair
  const isCompared = view.pair.includes(driver)
  return (
    <li>
      <button
        type="button"
        className={isOut ? 'row row-out' : 'row'}
        aria-pressed={isCompared}
        onClick={() => {
          if (!isCompared) send({ do: 'compare-drivers', drivers: [first, driver] })
        }}
      >
        <span className="row-place">{place}</span>
        <span className="row-team" style={{ background: colourOf(driver) }} />
        <span className="row-code">{driver}</span>
        <span className="row-name">{nameOf(driver)}</span>
        {note && <span className="row-note">{note}</span>}
        <span className="row-value">{children}</span>
      </button>
    </li>
  )
}

const OUTCOMES: Record<string, string> = {
  retired: 'Out',
  disqualified: 'Disqualified',
  'not-classified': 'Not classified',
  'did-not-start': 'Did not start',
}

function Result(props: Props) {
  const { result } = props.session
  return (
    <ol>
      {result.map((row) => (
        <Row
          key={row.driver}
          {...props}
          place={row.position}
          driver={row.driver}
          isOut={!row.classified}
          note={row.penaltyMs ? `incl. ${row.penaltyMs / 1000} s penalty` : null}
        >
          {row.position === 1
            ? 'Winner'
            : row.gapMs !== null
              ? `+${gapText(row.gapMs)}`
              : (OUTCOMES[row.outcome] ??
                lapsDown((result[0]?.lapsCompleted ?? 0) - row.lapsCompleted))}
        </Row>
      ))}
    </ol>
  )
}

function Order(props: Props) {
  const { session, lap } = props
  const rows = useMemo(() => orderAfterLap(session, lap), [session, lap])
  return (
    <>
      <p className="list-note">At the end of lap {lap}</p>
      <ol>
        {rows.map((row) => (
          <Row
            key={row.driver}
            {...props}
            place={row.place ?? ''}
            driver={row.driver}
            isOut={row.place === null}
          >
            {orderText(row)} {row.place !== null && <Tyre tyre={row.tyre} />}
          </Row>
        ))}
      </ol>
    </>
  )
}

function orderText({ place, gapMs, lapsDown: down }: OrderRow): string {
  if (place === null) return 'Out'
  if (place === 1) return 'Leader'
  if (down > 0) return lapsDown(down)
  return gapMs === null ? '' : `+${gapText(gapMs)}`
}

const lapsDown = (laps: number) => `+${laps} lap${laps === 1 ? '' : 's'}`

function Pace(props: Props) {
  const { session, view } = props
  const { laps, rules } = view
  const rows = useMemo(() => typicalPace(session, laps, rules), [session, laps, rules])
  const [fastest] = rows
  const missing = session.entries.length - rows.length
  return (
    <>
      <p className="list-note">
        Typical lap{laps ? `, laps ${laps[0]} to ${laps[1]}` : ''}
        {rules.includes('clear-air') ? ', in clear air' : ''}, and how many laps count
      </p>
      <ol>
        {rows.map((row, i) => (
          <Row
            key={row.driver}
            {...props}
            place={i + 1}
            driver={row.driver}
            note={`${row.laps} laps`}
          >
            {i === 0 || !fastest
              ? lapTimeText(row.medianMs)
              : `+${((row.medianMs - fastest.medianMs) / 1000).toFixed(2)}`}
          </Row>
        ))}
      </ol>
      {missing > 0 && (
        <p className="list-note">
          {missing} driver{missing === 1 ? '' : 's'} with fewer than 5 laps that count
        </p>
      )}
    </>
  )
}

function Points(props: Props) {
  const { season, session, nameOf, colourOf } = props
  const [of, setOf] = useState<'drivers' | 'teams'>('drivers')
  const at = season.weekends.findIndex((weekend) => weekend.id === session.weekend)
  const [weekend, before] = [season.weekends[at], season.weekends[at - 1]]
  if (!weekend) return <p className="list-note">No points for this weekend.</p>
  const names = new Map(season.drivers.map((driver) => [driver.code, driver.lastName]))
  return (
    <>
      <div className="tabs tabs-small">
        {(['drivers', 'teams'] as const).map((one) => (
          <button key={one} type="button" aria-pressed={of === one} onClick={() => setOf(one)}>
            {one === 'drivers' ? 'Drivers' : 'Teams'}
          </button>
        ))}
      </div>
      <p className="list-note">
        After round {weekend.round} of {season.weekends.length}
      </p>
      {of === 'drivers' ? (
        <ol>
          {weekend.drivers.map(({ driver, points }, i) => {
            const old = before?.drivers.find((row) => row.driver === driver)?.points ?? 0
            const raced = session.entries.some((entry) => entry.driver === driver)
            const row = {
              place: i + 1,
              driver,
              note: `+${points - old}`,
              children: <b>{points}</b>,
            }
            return raced ? (
              <Row key={driver} {...props} {...row} />
            ) : (
              <li key={driver} className="row row-out">
                <span className="row-place">{i + 1}</span>
                <span className="row-team" />
                <span className="row-code">{driver}</span>
                <span className="row-name">{names.get(driver) ?? nameOf(driver)}</span>
                <span className="row-value">{points}</span>
              </li>
            )
          })}
        </ol>
      ) : (
        <ol>
          {weekend.teams.map(({ team, points }, i) => {
            const old = before?.teams.find((row) => row.team === team)?.points ?? 0
            const driver = session.entries.find((entry) => entry.team === team)?.driver ?? ''
            return (
              <li key={team} className="row">
                <span className="row-place">{i + 1}</span>
                <span className="row-team" style={{ background: colourOf(driver) }} />
                <span className="row-team-name">
                  {season.teams.find((one) => one.id === team)?.name ?? team}
                </span>
                <span className="row-note">+{points - old}</span>
                <span className="row-value">
                  <b>{points}</b>
                </span>
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
}
