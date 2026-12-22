import type { Evidence, Row } from '@racepace/core/analysis'
import type { LapRange } from '@racepace/core/view'
import { useState } from 'react'
import { gapText } from '../ui'
import type { LapScale } from './scale'

export type Phase = {
  name: string
  /** For a part too narrow for the whole name. */
  shortName: string
  from: number
  to: number
  gainedBy: string | null
  gainedMs: number
}

const NAMES: Record<string, string> = {
  start: 'Start',
  racing: 'Racing',
  'pit-lane': 'Pits',
  'safety-car': 'Safety car',
  'virtual-safety-car': 'VSC',
  'red-flag': 'Red flag',
}

const SHORT_NAMES: Record<string, string> = {
  Racing: 'Race',
  'Safety car': 'SC',
  'Red flag': 'Red',
}

/** The parts of the race, from the same calculation the engineer uses. */
export function phasesIn({ outcome }: Evidence, nameOf: (driver: string) => string): Phase[] {
  if (!outcome.found) return []
  return (outcome.tables.phases ?? []).map((row) => ({
    ...phaseName(row, nameOf),
    from: row.from?.is === 'lap' ? row.from.lap : 1,
    to: row.to?.is === 'lap' ? row.to.lap : 1,
    gainedBy: row.gainedBy?.is === 'driver' ? row.gainedBy.driver : null,
    gainedMs: row.gained?.is === 'time' ? row.gained.ms : 0,
  }))
}

function phaseName(
  { phase, inPits }: Row,
  nameOf: (driver: string) => string,
): Pick<Phase, 'name' | 'shortName'> {
  if (inPits?.is === 'driver')
    return { name: `${nameOf(inPits.driver)} in the pits`, shortName: 'Pits' }
  if (inPits) return { name: 'Both in the pits', shortName: 'Pits' }
  const name = phase?.is === 'name' ? (NAMES[phase.name] ?? phase.name) : ''
  return { name, shortName: SHORT_NAMES[name] ?? name }
}

export function Phases(props: {
  phases: readonly Phase[]
  laps: LapRange | null
  scale: LapScale
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
  onChoose: (laps: LapRange | null) => void
}) {
  const { phases, laps, scale, colourOf, nameOf, onChoose } = props
  // Only its first lap is kept, because another pair of drivers changes what happened in it.
  const [readFrom, setReadFrom] = useState<number | null>(null)
  const read = phases.find(({ from }) => from === readFrom)
  const sentence = ({ gainedBy, gainedMs }: Phase) =>
    `${gainedBy ? nameOf(gainedBy) : 'Nobody'} gained ${gapText(gainedMs)}`
  const middle = read ? scale.x((read.from - 1 + read.to) / 2) : 0
  return (
    <div className="phases">
      {phases.map((phase) => {
        const { name, shortName, from, to, gainedBy, gainedMs } = phase
        const [x, width] = [scale.x(from - 1), scale.x(to) - scale.x(from - 1) - 2]
        const isChosen = laps?.[0] === from && laps[1] === to
        return (
          <button
            key={from}
            type="button"
            className="phase"
            aria-pressed={isChosen}
            aria-label={`${lapsText(phase)}, ${name}: ${sentence(phase)}`}
            style={{ left: x, width, borderTopColor: gainedBy ? colourOf(gainedBy) : undefined }}
            onPointerEnter={() => setReadFrom(from)}
            onPointerLeave={() => setReadFrom(null)}
            onFocus={() => setReadFrom(from)}
            onBlur={() => setReadFrom(null)}
            onClick={() => onChoose(isChosen ? null : [from, to])}
          >
            {width > 90 ? (
              <>
                <b>{gainedBy ? `${gainedBy} ${gapText(gainedMs)}` : short(gainedMs)}</b>
                <span className="phase-name">{name}</span>
              </>
            ) : (
              // What does not fit is left to the title, because half a word helps nobody.
              <>
                {width > short(gainedMs).length * 8 + 6 && <b>{short(gainedMs)}</b>}
                {width > 38 && <span className="phase-name">{shortName}</span>}
              </>
            )}
          </button>
        )
      })}
      {read && (
        <div
          className="reading phase-reading"
          style={middle > scale.width / 2 ? { right: scale.width - middle } : { left: middle }}
          aria-hidden="true"
        >
          <b>{sentence(read)}</b>
          <span className="quiet">
            {read.name}, {lapsText(read).toLowerCase()}
          </span>
        </div>
      )}
    </div>
  )
}

const lapsText = ({ from, to }: Phase) => (from === to ? `Lap ${from}` : `Laps ${from} to ${to}`)

const short = (ms: number) => gapText(ms).replace(' s', '')
