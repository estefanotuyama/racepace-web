import type { ReactNode } from 'react'

export type ReadingLine = {
  key: string
  colour: string
  name: string
  value: ReactNode
  isBest?: boolean
}

type Props = {
  /** Where the values are, in pixels from the left of the chart. */
  x: number
  width: number
  height: number
  title: string
  lines: readonly ReadingLine[]
  /** What the values say together. */
  children?: ReactNode
}

/** Under the label of the playhead. */
const GUIDE_TOP = 16

/** The exact values at one place of a chart, beside a thin line that marks it. */
export function Reading({ x, width, height, title, lines, children }: Props) {
  const isRight = x > width / 2
  return (
    <>
      <span className="guide" style={{ left: x, height: height - GUIDE_TOP, top: GUIDE_TOP }} />
      <div
        className="reading"
        style={isRight ? { right: width - x + 12 } : { left: x + 12 }}
        role="status"
      >
        <b>{title}</b>
        {children}
        <ul>
          {lines.map(({ key, colour, name, value, isBest }) => (
            <li key={key} data-best={isBest}>
              <span className="swatch" style={{ background: colour }} />
              <span>{name}</span>
              <span className="reading-value">{value}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}
