import { z } from 'zod'

/** Raised whenever a stored file changes shape. Files are then rebuilt, never patched. */
export const FORMAT_VERSION = 1

export const formatVersion = z.literal(FORMAT_VERSION)
export const year = z.int().min(2018)
/** Whole milliseconds on the session clock, or a duration. Negative only before the clock starts. */
export const ms = z.int()
export const count = z.int().nonnegative()
export const position = z.int().positive()
/** The three letters the timing screens use. Unique within a season. */
export const driverCode = z.string().regex(/^[A-Z]{3}$/)
export const teamId = z.string().regex(/^[a-z0-9_]+$/)
export const weekendId = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
export const sessionId = z.enum([
  'practice-1',
  'practice-2',
  'practice-3',
  'sprint-qualifying',
  'sprint',
  'qualifying',
  'race',
])
