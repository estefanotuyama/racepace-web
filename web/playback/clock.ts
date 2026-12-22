import { useSyncExternalStore } from 'react'

/**
 * The replay's clock. It ticks 60 times a second, so it lives outside React and whoever draws the
 * replay listens to it directly.
 */
export type Clock = {
  /** Session time, in milliseconds. */
  now(): number
  isPlaying(): boolean
  speed(): number
  play(): void
  pause(): void
  setSpeed(speed: number): void
  seek(toMs: number): void
  /** The clock is about something longer or shorter now. */
  setEnd(endMs: number): void
  /** Called on every frame while playing, and after every change. */
  onTick(listener: () => void): () => void
}

/** A hidden tab draws no frames. When it comes back, the replay goes on where it was. */
const LONGEST_FRAME_MS = 250

export function createClock(
  startMs: number,
  firstEndMs: number,
  atMs: number,
  startSpeed: number,
): Clock {
  let endMs = firstEndMs
  let nowMs = atMs
  let speed = startSpeed
  let playing = false
  let frame = 0
  let lastFrameMs = 0
  const listeners = new Set<() => void>()
  const tell = () => {
    for (const listener of listeners) listener()
  }
  const inside = (ms: number) => Math.min(endMs, Math.max(startMs, ms))
  const step = (frameMs: number) => {
    nowMs = inside(nowMs + Math.min(LONGEST_FRAME_MS, frameMs - lastFrameMs) * speed)
    lastFrameMs = frameMs
    playing = nowMs < endMs
    if (playing) frame = requestAnimationFrame(step)
    tell()
  }
  return {
    now: () => nowMs,
    isPlaying: () => playing,
    speed: () => speed,
    play() {
      if (playing) return
      if (nowMs >= endMs) nowMs = startMs
      playing = true
      lastFrameMs = performance.now()
      frame = requestAnimationFrame(step)
      tell()
    },
    pause() {
      cancelAnimationFrame(frame)
      playing = false
      tell()
    },
    setSpeed(next) {
      speed = next
      tell()
    },
    seek(toMs) {
      nowMs = inside(toMs)
      tell()
    },
    setEnd(ms) {
      endMs = ms
      nowMs = inside(nowMs)
      tell()
    },
    onTick(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** A value read from the clock. The component only draws again when the value changes. */
export const useClock = <T extends string | number | boolean | null>(
  clock: Clock,
  read: (clock: Clock) => T,
): T => useSyncExternalStore(clock.onTick, () => read(clock))
