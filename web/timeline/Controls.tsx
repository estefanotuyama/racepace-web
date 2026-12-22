import type { RaceSession } from '@racepace/core/session'
import type { Command } from '@racepace/core/view'
import type { ReactNode } from 'react'
import { type Clock, useClock } from '../playback'
import { Chevron, Cross } from '../ui'
import type { RaceView } from '../view'

type Props = {
  session: RaceSession
  view: RaceView
  clock: Clock
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
  /** What the chart says right now, on the right. */
  children: ReactNode
}

const SPEEDS = [1, 10, 30]

export function Controls({ session, view, clock, colourOf, nameOf, send, children }: Props) {
  const isPlaying = useClock(clock, (c) => c.isPlaying())
  const speed = useClock(clock, (c) => c.speed())
  const [first, second] = view.pair
  const drivers = session.result.map((row) => row.driver)
  const nextSpeed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length] ?? 10
  const free = drivers.filter((d) => !view.pair.includes(d) && !view.others.includes(d))
  return (
    <div className="controls">
      <button
        type="button"
        className="button button-play"
        aria-label={isPlaying ? 'Pause' : 'Play'}
        onClick={() => (isPlaying ? clock.pause() : clock.play())}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor" aria-hidden="true">
          <path d={isPlaying ? 'M3 2h3v10H3zM8 2h3v10H8z' : 'M3 1.5v11l9-5.5z'} />
        </svg>
      </button>
      <button
        type="button"
        className="button button-speed"
        aria-label={`Speed ${speed} times. Change to ${nextSpeed}`}
        onClick={() => clock.setSpeed(nextSpeed)}
      >
        {speed}×
      </button>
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
      {view.others.map((driver) => (
        <button
          key={driver}
          type="button"
          className="button button-other"
          aria-label={`Remove ${nameOf(driver)}`}
          onClick={() =>
            send({ do: 'show-others', drivers: view.others.filter((other) => other !== driver) })
          }
        >
          <span className="swatch" style={{ background: colourOf(driver) }} />
          {driver}
          <Cross />
        </button>
      ))}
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
