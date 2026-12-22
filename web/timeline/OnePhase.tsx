import type { Command } from '@racepace/core/view'
import { gapText } from '../ui'
import type { RaceView } from '../view'
import type { Phase } from './Phases'

/** On a phone the parts of the race are read one at a time. */
export function OnePhase(props: {
  phases: readonly Phase[]
  laps: RaceView['laps']
  lap: number
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  send: (command: Command) => void
}) {
  const { phases, laps, lap, colourOf, nameOf, send } = props
  const at = phases.findIndex(({ from, to }) =>
    laps ? laps[0] === from && laps[1] === to : from <= lap && lap <= to,
  )
  const phase = phases[at]
  if (!phase) return null
  const choose = (next: Phase | undefined) => {
    if (next) send({ do: 'choose-laps', laps: [next.from, next.to] })
  }
  return (
    <div className="one-phase">
      <button
        type="button"
        className="button"
        aria-label="Previous part"
        disabled={at === 0}
        onClick={() => choose(phases[at - 1])}
      >
        ‹
      </button>
      <div
        style={{ borderTopColor: phase.gainedBy ? colourOf(phase.gainedBy) : undefined }}
        aria-live="polite"
      >
        <b>
          {phase.gainedBy ? nameOf(phase.gainedBy) : 'Nobody'} gained {gapText(phase.gainedMs)}
        </b>
        <span className="quiet">
          {phase.name}, laps {phase.from} to {phase.to}
        </span>
      </div>
      <button
        type="button"
        className="button"
        aria-label="Next part"
        disabled={at === phases.length - 1}
        onClick={() => choose(phases[at + 1])}
      >
        ›
      </button>
    </div>
  )
}
