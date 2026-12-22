import type { RaceSession, Replay } from '@racepace/core/session'
import { useEffect, useMemo, useRef } from 'react'
import { type Clock, carsOf } from '../playback'
import { useSize } from '../ui'
import { layOut } from './layOut'
import { Track } from './Track'
import './map.css'

export { LapMap } from './LapMap'
export { Readouts } from './Readouts'

type Props = {
  session: RaceSession
  replay: Replay
  clock: Clock
  /** The drivers who stand out, two at most. */
  chosen: readonly string[]
  colourOf: (driver: string) => string
}

/** The track with every car on it. Cars are moved directly on every frame, not through React. */
export function TrackMap({ session, replay, clock, chosen, colourOf }: Props) {
  const [box, { width, height }] = useSize<HTMLDivElement>()
  const isSmall = width < 500 || height < 240
  const drawing = useMemo(
    () => (width && height ? layOut(replay.track, width, height, isSmall ? 26 : 40) : null),
    [replay, width, height, isSmall],
  )
  const readCar = useMemo(() => carsOf(replay), [replay])
  const cars = useRef(new Map<string, HTMLDivElement>())

  useEffect(() => {
    if (!drawing) return
    const draw = () => {
      const now = clock.now()
      for (const [driver, element] of cars.current) {
        const car = readCar(driver, now)
        const [x, y] = car ? drawing.pointAt(car.progressM, car.leftM) : [0, 0]
        element.hidden = !car
        element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
        element.dataset.y = `${y}`
      }
      placeNames(cars.current, chosen)
    }
    draw()
    return clock.onTick(draw)
  }, [drawing, readCar, clock, chosen])

  // The chosen ones are drawn last, so nobody covers them.
  const [first, second] = chosen
  const others = session.entries.map((e) => e.driver).filter((driver) => !chosen.includes(driver))
  const areTeammates = first && second && colourOf(first) === colourOf(second)
  return (
    <div className="map" ref={box}>
      {drawing && (
        <svg width={width} height={height} role="img" aria-label="The track, with every car on it">
          <Track {...{ drawing, replay }} hasLabels={!isSmall} />
        </svg>
      )}
      {/* Each car is its own layer. The browser moves it without drawing the track again. */}
      {[...others, ...chosen.toReversed()].map((driver) => (
        <div
          key={driver}
          className="car"
          data-is={driver === first ? 'first' : driver === second ? 'second' : 'other'}
          style={
            driver === second && areTeammates
              ? { borderColor: colourOf(driver), background: 'var(--ground)' }
              : { background: colourOf(driver) }
          }
          ref={(element) => {
            if (element) cars.current.set(driver, element)
            return () => void cars.current.delete(driver)
          }}
        >
          {chosen.includes(driver) && <span>{driver}</span>}
        </div>
      ))}
    </div>
  )
}

/** The name goes above the upper car and below the lower one, so they never cover each other. */
function placeNames(cars: ReadonlyMap<string, HTMLElement>, chosen: readonly string[]) {
  const [first, second] = chosen.map((driver) => cars.get(driver))
  const isFirstUpper = !second || Number(first?.dataset.y) <= Number(second.dataset.y)
  first?.setAttribute('data-name', isFirstUpper ? 'above' : 'below')
  second?.setAttribute('data-name', isFirstUpper ? 'below' : 'above')
}
