import type { Lap, RaceSession } from '@racepace/core/session'
import { Tyre } from '../ui'
import type { LapScale } from './scale'

type Stint = { from: number; to: number; tyre: Lap['tyre'] }

/** The tyres a driver was on, lap by lap, under the chart. */
export function Stints(props: { session: RaceSession; driver: string; scale: LapScale }) {
  const { session, driver, scale } = props
  return (
    <div className="stints">
      <span className="stints-driver">{driver}</span>
      {stintsOf(session, driver).map(({ from, to, tyre }) => (
        <span
          key={from}
          className="stint"
          style={{ left: scale.x(from - 1), width: scale.x(to) - scale.x(from - 1) - 2 }}
        >
          <Tyre tyre={tyre} />
          <span className="stint-laps">{to - from + 1} laps</span>
        </span>
      ))}
    </div>
  )
}

function stintsOf(session: RaceSession, driver: string): Stint[] {
  const stints = new Map<number, Stint>()
  for (const lap of session.laps) {
    if (lap.driver !== driver || lap.stint === null) continue
    const open = stints.get(lap.stint)
    if (open) {
      open.to = Math.max(open.to, lap.lap)
      open.tyre ??= lap.tyre
    } else stints.set(lap.stint, { from: lap.lap, to: lap.lap, tyre: lap.tyre })
  }
  return [...stints.values()]
}
