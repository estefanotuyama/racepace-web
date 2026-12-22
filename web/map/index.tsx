import type { RaceSession, Replay } from '@racepace/core/session'
import { useEffect, useMemo, useRef } from 'react'
import { type CarState, type Clock, carsOf } from '../playback'
import { useWidth } from '../ui'
import { layOut } from './track'

type Props = {
  session: RaceSession
  replay: Replay
  clock: Clock
  pair: readonly [string, string]
  colourOf: (driver: string) => string
  nameOf: (driver: string) => string
}

const HEIGHT = 440
const PHONE_HEIGHT = 222

/** The track with every car on it. Cars are moved directly on every frame, not through React. */
export function TrackMap({ session, replay, clock, pair, colourOf, nameOf }: Props) {
  const [box, width] = useWidth<HTMLDivElement>()
  const isSmall = width < 500
  const height = isSmall ? PHONE_HEIGHT : HEIGHT
  const drawing = useMemo(
    () => (width ? layOut(replay.track, width, height, isSmall ? 26 : 40) : null),
    [replay, width, height, isSmall],
  )
  const readCar = useMemo(() => carsOf(replay), [replay])
  const cars = useRef(new Map<string, HTMLDivElement>())
  const readouts = useRef(new Map<string, HTMLDivElement>())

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
      placeNames(cars.current, pair)
      for (const [driver, element] of readouts.current) writeReadout(element, readCar(driver, now))
    }
    draw()
    return clock.onTick(draw)
  }, [drawing, readCar, clock, pair])

  // The pair is drawn last, so nobody covers them.
  const [first, second] = pair
  const others = session.entries.map((e) => e.driver).filter((driver) => !pair.includes(driver))
  const areTeammates = colourOf(first) === colourOf(second)
  return (
    <>
      <div className="map" ref={box} style={{ height }}>
        {drawing && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label="The track, with every car on it"
          >
            <polygon className="track-edge" points={drawing.line.join(' ')} />
            <polygon className="track" points={drawing.line.join(' ')} />
            <FinishLine line={drawing.line} />
            {!isSmall &&
              replay.track.corners.map(({ label, xM, yM }) => {
                const [x, y] = drawing.labelAt(xM, yM, 21)
                return (
                  <text key={label} className="corner" x={x} y={y + 4}>
                    {label}
                  </text>
                )
              })}
          </svg>
        )}
        {/* Each car is its own layer. The browser moves it without drawing the track again. */}
        {[...others, second, first].map((driver) => (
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
            {pair.includes(driver) && <span>{driver}</span>}
          </div>
        ))}
      </div>
      <div className="readouts">
        {pair.map((driver) => (
          <div
            key={driver}
            className="readout"
            style={{ borderColor: colourOf(driver) }}
            ref={(element) => {
              if (element) readouts.current.set(driver, element)
              return () => void readouts.current.delete(driver)
            }}
          >
            <span className="readout-name">{nameOf(driver)}</span>
            <span className="quiet" data-value="gear" />
            <span className="readout-speed" data-value="speed" />
            <span className="quiet">km/h</span>
            <span className="readout-bar">
              <span data-value="bar" />
            </span>
            <span className="quiet readout-pedal" data-value="pedal" />
          </div>
        ))}
      </div>
    </>
  )
}

/** The name goes above the upper car and below the lower one, so they never cover each other. */
function placeNames(cars: ReadonlyMap<string, HTMLElement>, pair: readonly [string, string]) {
  const [first, second] = pair.map((driver) => cars.get(driver))
  const isFirstUpper = Number(first?.dataset.y) <= Number(second?.dataset.y)
  first?.setAttribute('data-name', isFirstUpper ? 'above' : 'below')
  second?.setAttribute('data-name', isFirstUpper ? 'below' : 'above')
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

function writeReadout(element: HTMLElement, car: CarState | null) {
  const set = (name: string, text: string) => {
    const target = element.querySelector(`[data-value="${name}"]`)
    if (target && target.textContent !== text) target.textContent = text
  }
  set('gear', car ? `gear ${car.gear}` : '')
  set('speed', car ? `${Math.round(car.speedKph)}` : '–')
  set('pedal', car ? (car.isBraking ? 'Braking' : `Throttle ${car.throttlePct}%`) : 'Not on track')
  const bar = element.querySelector<HTMLElement>('[data-value="bar"]')
  if (bar) bar.style.width = `${car?.throttlePct ?? 0}%`
}
