import type { Replay } from '@racepace/core/session'
import { useEffect, useMemo, useRef } from 'react'
import { type CarState, type Clock, carsOf } from '../playback'

type Props = {
  replay: Replay
  clock: Clock
  /** `atMs` says when to read this car, in session time, while the clock is at `nowMs`. */
  cars: readonly {
    driver: string
    name: string
    colour: string
    atMs: (nowMs: number) => number
    /** Keeps its place, so nothing moves while another driver is chosen. */
    isHidden?: boolean
  }[]
}

/** What two cars are doing right now. Written directly on every frame, not through React. */
export function Readouts({ replay, clock, cars }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const readCar = useMemo(() => carsOf(replay), [replay])
  useEffect(() => {
    const write = () => {
      for (const [i, { driver, atMs }] of cars.entries()) {
        const element = box.current?.children[i]
        if (element) writeReadout(element, readCar(driver, atMs(clock.now())))
      }
    }
    write()
    return clock.onTick(write)
  }, [clock, readCar, cars])
  return (
    <div className="readouts" ref={box}>
      {cars.map(({ driver, name, colour, isHidden }, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: both can be the same driver
          key={`${driver}${i}`}
          className="readout"
          style={{ borderColor: colour, visibility: isHidden ? 'hidden' : undefined }}
        >
          <span className="readout-name">{name}</span>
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
  )
}

function writeReadout(element: Element, car: CarState | null) {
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
