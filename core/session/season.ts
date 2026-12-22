import { z } from 'zod'
import {
  count,
  driverCode,
  formatVersion,
  position,
  sessionId,
  teamId,
  weekendId,
  year,
} from './common.ts'

const team = z.strictObject({
  id: teamId,
  name: z.string().min(1),
  /** Some are white. */
  colour: z.string().regex(/^#[0-9a-f]{6}$/),
})

const driver = z.strictObject({
  code: driverCode,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
})

const points = z.number().nonnegative()

const weekend = z.strictObject({
  id: weekendId,
  round: position,
  name: z.string().min(1),
  circuit: z.string().min(1),
  /** Where the track is, which is what people call a race: Monza, Suzuka, Austin. */
  city: z.string().min(1),
  country: z.string().min(1),
  sessions: z
    .array(
      z.strictObject({
        id: sessionId,
        startsAt: z.iso.datetime().nullable(),
        /** The prepared files. Null until the session is published. */
        files: z
          .strictObject({ session: z.string().min(1), replay: z.string().min(1).nullable() })
          .nullable(),
      }),
    )
    .min(1),
  /** Who came first, second and third in the race. Null until it is over. */
  podium: z.tuple([driverCode, driverCode, driverCode]).nullable(),
  /** The championship after this round. `team` is the one the driver raced for here, if any. */
  drivers: z.array(
    z.strictObject({ driver: driverCode, team: teamId.nullable(), points, wins: count }),
  ),
  teams: z.array(z.strictObject({ team: teamId, points, wins: count })),
})

export const seasonSchema = z.strictObject({
  formatVersion,
  year,
  teams: z.array(team).min(1),
  drivers: z.array(driver).min(1),
  weekends: z.array(weekend).min(1),
})

export type Season = z.infer<typeof seasonSchema>
export type Weekend = z.infer<typeof weekend>
