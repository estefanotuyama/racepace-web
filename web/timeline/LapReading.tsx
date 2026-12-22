import { type Evidence, gapByLap } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import { useMemo } from 'react'
import { gapText, lapTimeText, Tyre } from '../ui'
import { type Columns, Reading } from './Reading'

type Props = {
  session: RaceSession
  pair: readonly [string, string]
  others: readonly string[]
  lap: number
  /** Says which laps count, when the chart is about pace. */
  pace: Evidence | null
  width: number
  left: number
  isSmall: boolean
  isMoving: boolean
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
}

/** Wide enough for `Verstappen ahead by 1:14.4` and for `Hulkenberg 2:16.1 ahead of HAM`. */
export const LAP_COLUMNS: Columns = {
  place: 100,
  says: 192,
  named: 252,
  coded: 192,
  beside: 442,
  rows: 1,
}
/** Here everybody only has a lap time. */
const PACE_COLUMNS: Columns = { ...LAP_COLUMNS, named: 188, coded: 146 }

const LEFT_OUT: Record<string, string> = {
  start: 'the start',
  'pit-lane': 'a stop',
  'not-green': 'not under green',
  'red-flag': 'around a red flag',
  'different-tyre': 'different tyres',
  traffic: 'in traffic',
  'no-lap': 'not driven by both',
  'no-time': 'no time',
}

/** One lap of everybody on the chart: the gap, the lap times and the tyres. */
export function LapReading(props: Props) {
  const { session, pair, others, lap, pace, colourOf, nameOf, ...line } = props
  const [first, second] = pair
  const gaps = useMemo(() => gapByLap(session, first, second), [session, first, second])
  const gapMs = gaps[lap]
  const othersMs = useMemo(
    () => new Map(others.map((driver) => [driver, gapByLap(session, first, driver)])),
    [session, first, others],
  )
  const reason = pace?.lapsLeftOut.find((left) => left.lap === lap)?.reason
  const says = pace ? (
    <span className="quiet">
      {pace.lapsUsed.includes(lap)
        ? 'Counts'
        : reason
          ? `Left out: ${LEFT_OUT[reason] ?? reason}`
          : 'Not among the chosen laps'}
    </span>
  ) : gapMs == null ? (
    <span className="quiet">No gap here</span>
  ) : (
    <b>
      {gapMs === 0 ? 'Level' : `${nameOf(gapMs > 0 ? first : second)} ahead by ${gapText(gapMs)}`}
    </b>
  )
  return (
    <Reading
      {...{ ...line, says }}
      columns={pace ? PACE_COLUMNS : LAP_COLUMNS}
      // A gap is known where a lap ends.
      place={lap === 0 ? 'The start' : pace ? `Lap ${lap}` : `After lap ${lap}`}
      lines={[...pair, ...others].map((driver) => {
        const row = session.laps.find((one) => one.driver === driver && one.lap === lap)
        // The line of another driver is a gap to the first one, so that is what it says.
        const toFirstMs = pace ? null : othersMs.get(driver)?.[lap]
        return {
          key: driver,
          colour: colourOf(driver),
          name: nameOf(driver),
          code: driver,
          value:
            toFirstMs != null ? (
              toFirstMs === 0 ? (
                `Level with ${first}`
              ) : (
                `${gapText(toFirstMs)} ${toFirstMs > 0 ? 'behind' : 'ahead of'} ${first}`
              )
            ) : row ? (
              <>
                {row.timeMs === null ? 'No time' : lapTimeText(row.timeMs)} <Tyre tyre={row.tyre} />
              </>
            ) : (
              '–'
            ),
        }
      })}
    />
  )
}
