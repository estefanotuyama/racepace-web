import type { Replay } from '@racepace/core/session'
import { carsOf } from './cars'

export type Progress = {
  /** How far around the lap the car is, from 0 to 1, so many milliseconds after its start. */
  shareAt: (ms: number) => number
  /** The other way around: when it was at that place. */
  msAt: (share: number) => number
}

type LapRow = { driver: string; lap: number; startMs: number; timeMs: number | null }

/** One car on one lap, by place instead of by time. */
export function progressOf(replay: Replay, { driver, lap, startMs, timeMs }: LapRow): Progress {
  const readCar = carsOf(replay)
  const shareAt = (ms: number) => {
    const car = readCar(driver, startMs + ms)
    const share = car ? car.progressM / replay.track.lengthM - (lap - 1) : 0
    return Math.min(1, Math.max(0, share))
  }
  const msAt = (share: number) => {
    // A car only moves forwards, so halving the lap again and again finds the moment.
    let [from, to] = [0, timeMs ?? 0]
    while (to - from > 2) {
      const middle = (from + to) / 2
      if (shareAt(middle) < share) from = middle
      else to = middle
    }
    return to
  }
  return { shareAt, msAt }
}
