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
export type Columns = {
  place: number
  says?: number
  named: number
  coded: number
  /** With less room than this beside the place, the values get lines of their own. */
  beside: number
  /** How many lines those are, however few values there are. */
  rows: number
}

/** Room for `+12 more`. */
const MORE_PX = 58
const LINE_PX = 20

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

/** The exact values of a chart, always in the same place above it. */
export function Reading(props: Props) {
  const { width, left, isSmall, columns, place, says, lines, note, isMoving } = props
  const room = width - left - columns.place - (columns.says ?? 0)
  const isStacked = isSmall || room < columns.beside
  const isCoded = isStacked || lines.length * columns.named > room
  const column = isCoded ? columns.coded : columns.named
  // A small chart shows all of them, because its page scrolls.
  const most = isSmall
    ? lines.length
    : isStacked
      ? Math.floor(width / column) * columns.rows
      : Math.floor(room / column)
  const isTooMany = lines.length > most
  const fitting = isTooMany
    ? isStacked
      ? most - 1
      : Math.floor((room - MORE_PX) / column)
    : lines.length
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
      <ul style={{ minHeight: isStacked ? columns.rows * LINE_PX : undefined }}>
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
