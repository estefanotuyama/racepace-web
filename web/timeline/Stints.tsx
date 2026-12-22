import { tyreSets } from '@racepace/core/analysis'
import type { RaceSession } from '@racepace/core/session'
import { Tyre } from '../ui'
import type { LapScale } from './scale'

/** The tyres a driver was on, lap by lap, under the chart. */
export function Stints(props: { session: RaceSession; driver: string; scale: LapScale }) {
  const { session, driver, scale } = props
  return (
    <div className="stints">
      <span className="stints-driver">{driver}</span>
      {tyreSets(session, driver).map(({ from, to, tyre }) => (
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
