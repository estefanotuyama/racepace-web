import type { RaceSession } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import type { ReactNode } from 'react'
import type { Clock } from '../playback'
import { Chevron, Cross } from '../ui'
import type { RaceView } from '../view'
import { ChooseNote } from './ChooseNote'
import { PlayButtons } from './PlayButtons'

type Props = {
  session: RaceSession
  view: RaceView
  chosen: readonly string[]
  clock: Clock
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
  /** What stands on the right. */
  children: ReactNode
}

const SPEEDS = [1, 10, 30]

export function Controls(props: Props) {
  const { view, chosen, clock, nameOf, send, children } = props
  return (
    <div className="controls">
      <PlayButtons clock={clock} speeds={SPEEDS} />
      {chosen.length < 2 ? <ChooseNote {...{ chosen, nameOf }} /> : <Drivers {...props} />}
      <span className="controls-status">{children}</span>
      <fieldset className="switch">
        <legend className="hidden">Chart</legend>
        {(['gap', 'pace'] as const).map((chart) => (
          <button
            key={chart}
            type="button"
            aria-pressed={view.chart === chart}
            onClick={() => send({ do: 'show-chart', chart })}
          >
            {chart === 'gap' ? 'Gap' : 'Lap times'}
          </button>
        ))}
      </fieldset>
    </div>
  )
}

/** Who is on the chart. */
function Drivers({ session, view, colourOf, nameOf, send }: Props) {
  const [first, second] = view.pair
  const drivers = session.result.map((row) => row.driver)
  const free = drivers.filter((d) => !view.pair.includes(d) && !view.others.includes(d))
  return (
    <>
      <DriverChoice
        label="First driver"
        driver={first}
        drivers={drivers.filter((driver) => driver !== second)}
        colour={colourOf(first)}
        shape={view.chart === 'pace' ? 'circle' : 'square'}
        nameOf={nameOf}
        onChoose={(driver) => send({ do: 'compare-drivers', drivers: [driver, second] })}
      />
      <DriverChoice
        label="Second driver"
        driver={second}
        drivers={drivers.filter((driver) => driver !== first)}
        colour={colourOf(second)}
        shape={view.chart === 'pace' ? 'diamond' : 'square'}
        nameOf={nameOf}
        onChoose={(driver) => send({ do: 'compare-drivers', drivers: [first, driver] })}
      />
      {view.others.length > 0 && (
        <span className="controls-others">
          {view.others.map((driver) => (
            <button
              key={driver}
              type="button"
              className="button button-other"
              aria-label={`Remove ${nameOf(driver)}`}
              onClick={() =>
                send({
                  do: 'show-others',
                  drivers: view.others.filter((other) => other !== driver),
                })
              }
            >
              <span className="swatch" style={{ background: colourOf(driver) }} />
              {driver}
              <Cross />
            </button>
          ))}
        </span>
      )}
      {free.length > 0 && (
        <label className="button choice choice-add">
          <span>Add driver</span>
          <select
            value=""
            aria-label="Add driver"
            onChange={(event) =>
              send({ do: 'show-others', drivers: [...view.others, event.target.value] })
            }
          >
            <option value="" disabled>
              Add driver
            </option>
            {free.map((driver) => (
              <option key={driver} value={driver}>
                {nameOf(driver)}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  )
}

function DriverChoice(props: {
  label: string
  driver: string
  drivers: readonly string[]
  colour: string
  /** The mark the chart draws this driver with. */
  shape: 'square' | 'circle' | 'diamond'
  nameOf: (driver: string) => string
  onChoose: (driver: string) => void
}) {
  const { label, driver, drivers, colour, shape, nameOf, onChoose } = props
  return (
    <label className="button choice">
      <span className="swatch" data-shape={shape} style={{ background: colour }} />
      <span className="choice-name">{nameOf(driver)}</span>
      <span className="choice-code">{driver}</span>
      <Chevron />
      <select aria-label={label} value={driver} onChange={(event) => onChoose(event.target.value)}>
        {drivers.map((other) => (
          <option key={other} value={other}>
            {nameOf(other)}
          </option>
        ))}
      </select>
    </label>
  )
}
