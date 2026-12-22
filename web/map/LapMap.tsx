import { WORTH_NAMING_KPH } from '@racepace/core/analysis'
import type { Replay } from '@racepace/core/session'
import type { DriverLap } from '@racepace/core/view'
import { useEffect, useMemo, useRef } from 'react'
import { type Clock, carsOf } from '../playback'
import { useSize } from '../ui'
import { layOut } from './layOut'
import { Track } from './Track'

/** One of the two laps. Both start at the same moment, wherever they were in the session. */
export type Ghost = {
  lap: DriverLap
  startMs: number
  colour: string
  /** Speed at evenly spaced places around the lap. */
  speeds: readonly (number | null)[]
}

type Props = {
  replay: Replay
  clock: Clock
  first: Ghost
  second: Ghost
  /** The part of the lap somebody points at on the chart, from 0 to 1. */
  pointed: number | null
}

/** Two laps on one track, coloured where either was clearly faster. */
export function LapMap({ replay, clock, first, second, pointed }: Props) {
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width < 500 || height < 240
  const drawing = useMemo(
    () => (width && height ? layOut(replay.track, width, height, isSmall ? 26 : 40) : null),
    [replay, width, height, isSmall],
  )
  const readCar = useMemo(() => carsOf(replay), [replay])
  const dots = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)] as const
  const [firstDot, secondDot] = dots

  useEffect(() => {
    if (!drawing) return
    const draw = () => {
      for (const [ghost, dot] of [
        [first, firstDot],
        [second, secondDot],
      ] as const) {
        const car = readCar(ghost.lap.driver, ghost.startMs + clock.now())
        if (!dot.current) continue
        dot.current.hidden = !car
        if (!car) continue
        const [x, y] = drawing.pointAt(car.progressM, car.leftM)
        dot.current.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
      }
    }
    draw()
    return clock.onTick(draw)
  }, [drawing, readCar, clock, first, second, firstDot, secondDot])

  return (
    <div className="map" ref={box}>
      {drawing && (
        <svg width={width} height={height} role="img" aria-label="Where each lap was faster">
          <Track {...{ drawing, replay }} hasLabels={!isSmall} />
          {fasterStretches(first, second).map(({ from, to, colour }) => (
            <polyline
              key={from}
              className="stretch"
              stroke={colour}
              points={Array.from({ length: 13 }, (_, i) =>
                drawing.pointAt((from + ((to - from) * i) / 12) * replay.track.lengthM, 0),
              ).join(' ')}
            />
          ))}
          {pointed !== null && (
            <PointedPlace at={drawing.pointAt(pointed * replay.track.lengthM, 0)} />
          )}
        </svg>
      )}
      {/* The first lap lies on the ring of the second, so both stay visible side by side. */}
      <div ref={secondDot} className="car" data-is="ring" style={{ borderColor: second.colour }} />
      <div ref={firstDot} className="car" data-is="first" style={{ background: first.colour }} />
    </div>
  )
}

function PointedPlace({ at: [x, y] }: { at: readonly [number, number] }) {
  return <circle className="pointed-place" cx={x} cy={y} r="9" />
}

/** Parts of the lap, from 0 to 1, where one car was clearly faster than the other. */
function fasterStretches(first: Ghost, second: Ghost) {
  const { length } = first.speeds
  const found: { from: number; to: number; colour: string }[] = []
  for (let i = 0; i < length - 1; i++) {
    const [a, b] = [first.speeds[i], second.speeds[i]]
    if (a == null || b == null || Math.abs(a - b) < WORTH_NAMING_KPH) continue
    const colour = a > b ? first.colour : second.colour
    const [from, to] = [i / (length - 1), (i + 1) / (length - 1)]
    const open = found.at(-1)
    if (open && open.to === from && open.colour === colour) open.to = to
    else found.push({ from, to, colour })
  }
  return found
}
