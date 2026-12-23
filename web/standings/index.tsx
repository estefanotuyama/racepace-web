import {
  lapsBehindWinner,
  type OrderRow,
  orderAfterLap,
  standingsAfter,
  typicalPace,
} from '@racepace/core/analysis'
import type { RaceSession, Season } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import { type ReactNode, useMemo, useState } from 'react'
import { gainedText, gapText, lapTimeText, Tyre } from '../ui'
import type { RaceView } from '../view'
import './standings.css'

export { QualifyingList } from './QualifyingList'
export { SeasonList } from './SeasonList'

type Props = {
  season: Season
  session: RaceSession
  view: RaceView
  /** The lap the replay is on. */
  lap: number
  /** The compared drivers. One of them can still be missing. */
  chosen: readonly string[]
  onPress: (driver: string) => void
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
}

const TABS = { result: 'Result', order: 'Order', pace: 'Pace', points: 'Points' } as const

/** Everyone in the race. Pressing a driver adds them to the comparison, or takes them out. */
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

type RowProps = Pick<Props, 'chosen' | 'colourOf' | 'nameOf' | 'onPress'> & {
  place: ReactNode
  driver: string
  note?: ReactNode
  isOut?: boolean
  children: ReactNode
}

function Row(props: RowProps) {
  const { chosen, colourOf, nameOf, onPress, place, driver, note, isOut, children } = props
  return (
    <li>
      <button
        type="button"
        className={isOut ? 'row row-out' : 'row'}
        aria-pressed={chosen.includes(driver)}
        onClick={() => onPress(driver)}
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
          note={row.penaltyMs ? <Penalty seconds={row.penaltyMs / 1000} /> : null}
        >
          {row.position === 1
            ? 'Winner'
            : row.gapMs !== null
              ? `+${gapText(row.gapMs)}`
              : (OUTCOMES[row.outcome] ?? lapsDown(lapsBehindWinner(props.session, row.driver)))}
        </Row>
      ))}
    </ol>
  )
}

function Penalty({ seconds }: { seconds: number }) {
  const meaning = `Includes a ${seconds} s penalty`
  return (
    <span className="penalty" role="img" aria-label={meaning} title={meaning}>
      {seconds}s
    </span>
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
            isOut={row.isOut}
          >
            {orderText(row)} {!row.isOut && <Tyre tyre={row.tyre} />}
          </Row>
        ))}
      </ol>
    </>
  )
}

function orderText({ isOut, place, gapMs, lapsDown: down }: OrderRow): string {
  if (isOut) return 'Out'
  if (place === 1) return 'Leader'
  if (down > 0) return lapsDown(down)
  return gapMs === null ? '' : `+${gapText(gapMs)}`
}

const lapsDown = (laps: number) => `+${laps} lap${laps === 1 ? '' : 's'}`

function Pace(props: Props) {
  const { session, view } = props
  const { laps, rules } = view
  const rows = useMemo(() => typicalPace(session, laps, rules), [session, laps, rules])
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
            {i === 0 ? lapTimeText(row.medianMs) : `+${(row.behindMs / 1000).toFixed(2)}`}
          </Row>
        ))}
        {missing > 0 && (
          <li>
            <p className="list-note">
              {missing} driver{missing === 1 ? '' : 's'} with fewer than 5 laps that count
            </p>
          </li>
        )}
      </ol>
    </>
  )
}

function Points(props: Props) {
  const { season, session, nameOf, colourOf } = props
  const [of, setOf] = useState<'drivers' | 'teams'>('drivers')
  const weekend = season.weekends.find((one) => one.id === session.weekend)
  if (!weekend) return <p className="list-note">No points for this weekend.</p>
  const rows = standingsAfter(season, of, weekend.round)
  const raced = new Set(session.entries.map((entry) => entry.driver))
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
        Round {weekend.round} of {season.weekends.length}, + from this weekend
      </p>
      <ol>
        {rows.map(({ name, points, gained }, i) => {
          if (of === 'drivers' && raced.has(name)) {
            return (
              <Row key={name} {...props} place={i + 1} driver={name} note={gainedText(gained)}>
                <b>{points}</b>
              </Row>
            )
          }
          const member = session.entries.find((entry) => entry.team === name)?.driver
          return (
            <li key={name} className={member ? 'row' : 'row row-out'}>
              <span className="row-place">{i + 1}</span>
              <span
                className="row-team"
                style={{ background: member ? colourOf(member) : undefined }}
              />
              {of === 'drivers' ? (
                <>
                  <span className="row-code">{name}</span>
                  <span className="row-name">{nameOf(name)}</span>
                </>
              ) : (
                <span className="row-team-name">{nameOf(name)}</span>
              )}
              <span className="row-note">{gainedText(gained)}</span>
              <span className="row-value">
                <b>{points}</b>
              </span>
            </li>
          )
        })}
      </ol>
    </>
  )
}
