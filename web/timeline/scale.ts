/** Where laps are drawn. Every row of the timeline shares it, so they line up. */
export type LapScale = { left: number; right: number; width: number; x: (lap: number) => number }

export function lapScale(width: number, laps: number, isSmall: boolean): LapScale {
  const [left, right] = isSmall ? [36, 6] : [46, 104]
  return { left, right, width, x: (lap) => left + (lap / laps) * (width - left - right) }
}

/** The smallest round step that keeps the lines far enough apart to read. */
export function roundStep(pixelsPerUnit: number, steps: readonly number[], apart = 24): number {
  return steps.find((step) => step * pixelsPerUnit >= apart) ?? steps.at(-1) ?? 1
}
