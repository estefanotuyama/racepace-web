import { type Evidence, gapByLap } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import { useMemo } from 'react'
import { gapText, lapTimeText, Tyre } from '../ui'
import { Reading } from './Reading'

type Props = {
  session: RaceSession
  pair: readonly [string, string]
  others: readonly string[]
  lap: number
  /** Says which laps count, when the chart is about pace. */
  pace: Evidence | null
  x: number
  width: number
  height: number
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
}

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
  const { session, pair, others, lap, pace, x, width, height, colourOf, nameOf } = props
  const [first, second] = pair
  const gaps = useMemo(() => gapByLap(session, first, second), [session, first, second])
  const gapMs = gaps[lap]
  const othersMs = useMemo(
    () => new Map(others.map((driver) => [driver, gapByLap(session, first, driver)])),
    [session, first, others],
  )
  const reason = pace?.lapsLeftOut.find((left) => left.lap === lap)?.reason
  return (
    <Reading
      {...{ x, width, height }}
      title={lap === 0 ? 'The start' : `Lap ${lap}`}
      lines={[...pair, ...others].map((driver) => {
        const row = session.laps.find((one) => one.driver === driver && one.lap === lap)
        // The line of another driver is a gap to the first one, so that is what it says.
        const toFirstMs = pace ? null : othersMs.get(driver)?.[lap]
        return {
          key: driver,
          colour: colourOf(driver),
          name: nameOf(driver),
          value: row ? (
            <>
              {toFirstMs != null
                ? `${gapText(toFirstMs)} ${toFirstMs > 0 ? 'behind' : 'ahead of'} ${first}`
                : row.timeMs === null
                  ? 'No time'
                  : lapTimeText(row.timeMs)}{' '}
              <Tyre tyre={row.tyre} />
            </>
          ) : (
            '–'
          ),
        }
      })}
    >
      {pace ? (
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
        <span>
          {gapMs === 0
            ? 'Level'
            : `${nameOf(gapMs > 0 ? first : second)} ahead by ${gapText(gapMs)}`}
        </span>
      )}
    </Reading>
  )
}
