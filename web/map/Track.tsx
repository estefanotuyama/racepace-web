import type { Replay } from '@racepace/core/session'
import type { layOut } from './layOut'

type Props = { drawing: ReturnType<typeof layOut>; replay: Replay; hasLabels: boolean }

/** The track itself, with its finish line and the numbers of the corners. */
export function Track({ drawing, replay, hasLabels }: Props) {
  return (
    <>
      <polygon className="track-edge" points={drawing.line.join(' ')} />
      <polygon className="track" points={drawing.line.join(' ')} />
      <FinishLine line={drawing.line} />
      {hasLabels &&
        replay.track.corners.map(({ label, xM, yM }) => {
          const [x, y] = drawing.labelAt(xM, yM, 21)
          return (
            <text key={label} className="corner" x={x} y={y + 4}>
              {label}
            </text>
          )
        })}
    </>
  )
}

function FinishLine({ line }: { line: readonly (readonly [number, number])[] }) {
  const [from, to] = [line[0], line[2]]
  if (!from || !to) return null
  const direction = Math.atan2(to[1] - from[1], to[0] - from[0]) + Math.PI / 2
  const [dx, dy] = [10 * Math.cos(direction), 10 * Math.sin(direction)]
  return (
    <line
      className="finish-line"
      x1={from[0] - dx}
      y1={from[1] - dy}
      x2={from[0] + dx}
      y2={from[1] + dy}
    />
  )
}
