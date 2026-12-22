import type { ReactNode } from 'react'

export type ReadingLine = {
  key: string
  colour: string
  name: string
  /** Takes the place of the name when there are many. */
  code: string
  value: ReactNode
  isBest?: boolean
}

/** How wide each part is, in pixels, so nothing moves while the values change. */
export type Columns = { place: number; says?: number; named: number; coded: number }

/** Room for `+12 more`. */
const MORE_PX = 58

type Props = {
  /** The width of the chart, and where its lines start. */
  width: number
  left: number
  isSmall: boolean
  columns: Columns
  place: string
  /** What the values say together. */
  says?: ReactNode
  lines: readonly ReadingLine[]
  /** What is said instead of values. */
  note?: string | undefined
  /** Values that run along with the replay are not read aloud. */
  isMoving?: boolean
}

/** The exact values of a chart, always in the same line above it. */
export function Reading(props: Props) {
  const { width, left, isSmall, columns, place, says, lines, note, isMoving } = props
  const room = width - left - columns.place - (columns.says ?? 0)
  // Without room for two, the values are on lines of their own, where all of them fit.
  const isStacked = isSmall || room < 2 * columns.coded
  const isCoded = isStacked || lines.length * columns.named > room
  const column = isCoded ? columns.coded : columns.named
  const fitting =
    isStacked || lines.length * column <= room
      ? lines.length
      : Math.max(2, Math.floor((room - MORE_PX) / column))
  const hidden = lines.length - fitting
  return (
    <div
      className="reading"
      data-stacked={isStacked || undefined}
      style={{ paddingLeft: isStacked ? 0 : left }}
      aria-live={isMoving ? 'off' : 'polite'}
    >
      <b style={{ minWidth: columns.place }}>{place}</b>
      {columns.says && <span style={{ minWidth: columns.says }}>{says}</span>}
      {note && <span className="quiet">{note}</span>}
      <ul>
        {lines.slice(0, fitting).map(({ key, colour, name, code, value, isBest }) => (
          <li key={key} data-best={isBest} style={{ width: column }}>
            <span className="swatch" style={{ background: colour }} />
            {isCoded ? code : name}
            <span className="reading-value">{value}</span>
          </li>
        ))}
        {hidden > 0 && <li className="quiet">+{hidden} more</li>}
      </ul>
    </div>
  )
}

/** Under the label. */
const GUIDE_TOP = 18

/** Marks the place somebody points at. Its values are in the line above the chart. */
export function Guide(props: { x: number; width: number; height: number; children: string }) {
  const { x, width, height, children } = props
  // Half of the label, so that it stays inside the chart at both ends.
  const half = children.length * 3.7 + 9
  return (
    <>
      <span className="guide" style={{ left: x, height: height - GUIDE_TOP, top: GUIDE_TOP }} />
      <span className="guide-label" style={{ left: Math.min(width - half, Math.max(half, x)) }}>
        {children}
      </span>
    </>
  )
}

/** The dot where a line crosses the guide. */
export function Mark({ x, y, colour }: { x: number; y: number; colour: string }) {
  return <circle className="mark" cx={x} cy={y} r="4.5" fill={colour} />
}
