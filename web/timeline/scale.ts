/** Where laps are drawn. Every row of the timeline shares it, so they line up. */
export type LapScale = {
  left: number
  right: number
  width: number
  x: (lap: number) => number
  /** The other way around: how many laps are done at this place. */
  lapsAt: (x: number) => number
}

/** Narrower than this, a chart leaves out what does not fit. */
export const SMALL_PX = 560

export function lapScale(width: number, laps: number, isSmall: boolean): LapScale {
  const [left, right] = isSmall ? [36, 6] : [46, 104]
  const room = width - left - right
  return {
    left,
    right,
    width,
    x: (lap) => left + (lap / laps) * room,
    lapsAt: (x) => Math.min(laps, Math.max(0, ((x - left) / room) * laps)),
  }
}

/** The smallest round step that keeps the lines far enough apart to read. */
export function roundStep(pixelsPerUnit: number, steps: readonly number[], apart = 24): number {
  return steps.find((step) => step * pixelsPerUnit >= apart) ?? steps.at(-1) ?? 1
}
