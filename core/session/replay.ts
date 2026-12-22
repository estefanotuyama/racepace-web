import { z } from 'zod'
import { count, driverCode, formatVersion, ms, sessionId, weekendId, year } from './common.ts'

/**
 * One value per frame, stored as the first value and then the change from the frame before.
 * Neighbouring frames are close, so this makes the file about a third smaller.
 */
const series = z.array(z.int()).min(1)

const metres = z.number()

const track = z.strictObject({
  lengthM: metres.positive(),
  /** Points of the track line, evenly spaced from the finish line around the lap. */
  line: z.array(z.tuple([metres, metres, metres])).min(3),
  /** Turns the map the way it is usually drawn. Null for the newest tracks. */
  rotationDeg: z.number().nullable(),
  corners: z.array(
    z.strictObject({ label: z.string().min(1), trackM: metres, xM: metres, yM: metres }),
  ),
})

/** A stretch without holes. A lap missing from the source starts a new run. */
const run = z.strictObject({
  startFrame: count,
  /** Distance raced since the finish line at the start of lap 1. Whole laps plus place on the line. */
  progressM: series,
  /** Metres left of the line. Close to 0 except in the pits and in rare faults of the source. */
  leftM: series,
  speedKph: series,
  throttlePct: series,
  gear: series,
  /** 1 while braking, otherwise 0. */
  braking: series,
})

export const replaySchema = z.strictObject({
  formatVersion,
  year,
  weekend: weekendId,
  session: sessionId,
  framesPerSecond: z.int().positive(),
  /** Session clock at frame 0. */
  startMs: ms,
  track,
  cars: z.array(z.strictObject({ driver: driverCode, runs: z.array(run).min(1) })).min(1),
})

export type Replay = z.infer<typeof replaySchema>
