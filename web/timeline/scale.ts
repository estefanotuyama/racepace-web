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

const LABEL_PX = 15

/**
 * Moves names apart that would lie on each other, without leaving the chart. When there are more
 * names than room, the highest ones are kept.
 */
export function spread<T extends { y: number }>(
  labels: readonly T[],
  top: number,
  bottom: number,
): T[] {
  const room = Math.floor((bottom - top) / LABEL_PX) + 1
  const named = [...labels].sort((a, b) => a.y - b.y).slice(0, room)
  const placed: T[] = []
  for (const label of named) {
    const above = placed.at(-1)?.y ?? Number.NEGATIVE_INFINITY
    placed.push({ ...label, y: Math.max(label.y, above + LABEL_PX) })
  }
  let below = Number.POSITIVE_INFINITY
  return placed.toReversed().map((label) => {
    below = Math.min(label.y, bottom, below - LABEL_PX)
    return { ...label, y: below }
  })
}
