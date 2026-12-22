import type { Replay } from '@racepace/core/session'

export type CarState = {
  /** Distance raced since the finish line at the start of lap 1. */
  progressM: number
  leftM: number
  speedKph: number
  throttlePct: number
  gear: number
  isBraking: boolean
}

type StoredRun = Replay['cars'][number]['runs'][number]

type ReadCar = (driver: string, atMs: number) => CarState | null

/** Unpacking takes a moment, and the map, the chart and the speeds all read the same cars. */
const unpacked = new WeakMap<Replay, ReadCar>()

/** Where every car is at a moment. Reading is cheap enough for every frame. */
export function carsOf(replay: Replay): ReadCar {
  const read = unpacked.get(replay) ?? readerOf(replay)
  unpacked.set(replay, read)
  return read
}

function readerOf(replay: Replay): ReadCar {
  const cars = new Map(replay.cars.map((car) => [car.driver, car.runs.map(unpack)]))
  return (driver, atMs) => {
    const frame = ((atMs - replay.startMs) / 1000) * replay.framesPerSecond
    const run = cars.get(driver)?.find((r) => frame >= r.start && frame <= r.start + r.last)
    if (!run) return null
    const at = Math.floor(frame - run.start)
    const next = Math.min(at + 1, run.last)
    const share = frame - run.start - at
    const between = (values: Float32Array) => {
      const from = values[at] ?? 0
      return from + ((values[next] ?? from) - from) * share
    }
    return {
      progressM: between(run.progressM),
      leftM: between(run.leftM),
      speedKph: between(run.speedKph),
      throttlePct: run.throttlePct[at] ?? 0,
      gear: run.gear[at] ?? 0,
      isBraking: run.braking[at] === 1,
    }
  }
}

const unpack = (run: StoredRun) => ({
  start: run.startFrame,
  last: run.progressM.length - 1,
  progressM: summed(run.progressM),
  leftM: summed(run.leftM),
  speedKph: summed(run.speedKph),
  throttlePct: summed(run.throttlePct),
  gear: summed(run.gear),
  braking: summed(run.braking),
})

/** The file holds the first value and then every change from the one before. */
function summed(changes: readonly number[]): Float32Array {
  let value = 0
  return Float32Array.from(changes, (change) => {
    value += change
    return value
  })
}
