import type { Evidence, Row } from '@racepace/core/analysis'
import type { LapRange } from '@racepace/core/view'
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
  /** Hears the first lap of the part somebody points at. */
  onRead: (from: number | null) => void
  onChoose: (laps: LapRange | null) => void
}) {
  const { phases, laps, scale, colourOf, nameOf, onRead, onChoose } = props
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
            aria-label={`${lapsText(phase)}, ${name}: ${gainedText(phase, nameOf)}`}
            style={{ left: x, width, borderTopColor: gainedBy ? colourOf(gainedBy) : undefined }}
            onPointerEnter={() => onRead(from)}
            onPointerLeave={() => onRead(null)}
            onFocus={() => onRead(from)}
            onBlur={() => onRead(null)}
            onClick={() => onChoose(isChosen ? null : [from, to])}
          >
            {width > 90 ? (
              <>
                <b>{gainedBy ? `${gainedBy} ${gapText(gainedMs)}` : short(gainedMs)}</b>
                <span className="phase-name">{name}</span>
              </>
            ) : (
              // What does not fit is in the line above the chart, because half a word helps nobody.
              <>
                {width > short(gainedMs).length * 8 + 6 && <b>{short(gainedMs)}</b>}
                {width > 38 && <span className="phase-name">{shortName}</span>}
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}

export const lapsText = ({ from, to }: Phase) =>
  from === to ? `Lap ${from}` : `Laps ${from} to ${to}`

export const gainedText = ({ gainedBy, gainedMs }: Phase, nameOf: (driver: string) => string) =>
  `${gainedBy ? nameOf(gainedBy) : 'Nobody'} gained ${gapText(gainedMs)}`

const short = (ms: number) => gapText(ms).replace(' s', '')
