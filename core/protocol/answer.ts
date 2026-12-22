import { z } from 'zod'
import type { Evidence, Row, Value } from '../analysis'

/** One sentence of an answer, with what kind of claim it is and what it rests on. */
export const claimSchema = z.strictObject({
  tag: z.enum(['measured', 'inferred', 'cant-tell']),
  /** Figures are written as references such as {e1.by}. The page fills them in. */
  text: z.string().min(1).max(500),
  /** The evidence behind it, by its short name alone. */
  evidence: z.array(z.string().regex(/^e\d+$/)),
})
export type Claim = z.infer<typeof claimSchema>

export const answerSchema = z.strictObject({ claims: z.array(claimSchema).min(1).max(6) })
export type Answer = z.infer<typeof answerSchema>

/** Evidence by its short name in this answer, such as e1. */
export type EvidenceByRef = ReadonlyMap<string, Evidence>

const REFERENCE = /\{(e\d+)\.([a-zA-Z]+)(?:\.(\w+)\.([a-zA-Z]+))?\}/g

/** Fills in the references. The ones that point at nothing are listed and left as they are. */
export function fillIn(
  text: string,
  evidence: EvidenceByRef,
  nameOf: (code: string) => string,
): { text: string; unknown: string[] } {
  const unknown: string[] = []
  const filled = text.replace(REFERENCE, (reference, ref, key, row, column) => {
    const value = lookUp(evidence.get(ref), key, row, column)
    if (value) return write(value, nameOf)
    unknown.push(reference)
    return reference
  })
  return { text: filled, unknown }
}

/**
 * How each row of a table is called: by its driver when every driver has one row, and by its
 * number otherwise.
 */
export function rowNames(rows: readonly Row[]): string[] {
  const drivers = rows.flatMap(({ driver }) => (driver?.is === 'driver' ? [driver.driver] : []))
  const oneEach = drivers.length === rows.length && new Set(drivers).size === rows.length
  return oneEach ? drivers : rows.map((_, i) => `${i + 1}`)
}

/** `{e1.by}` is a value. `{e1.phases.2.gained}` and `{e1.result.VER.place}` are table cells. */
function lookUp(evidence: Evidence | undefined, key: string, row?: string, column?: string) {
  if (!evidence) return null
  const { outcome } = evidence
  if (row === undefined || column === undefined) return outcome.values[key] ?? null
  const rows = (outcome.found && outcome.tables[key]) || []
  return rows[rowNames(rows).indexOf(row)]?.[column] ?? null
}

/** Names that need more than their hyphens removed. */
const WORDS: Record<string, string> = {
  holds: 'the same however the laps are counted',
  'size-changes': 'the same driver, but by how much depends on which laps are counted',
  changes: 'a different driver depending on which laps are counted',
  unknown: 'untested on equal tyres, because they shared too few such laps',
}

/** A value the way people read it. */
export function write(value: Value, nameOf: (code: string) => string = (code) => code): string {
  switch (value.is) {
    case 'time':
      return writeTime(value.ms)
    case 'count':
      return `${value.count}`
    case 'place':
      return ordinal(value.place)
    case 'points':
      return `${value.points}`
    case 'speed':
      return `${value.kph} km/h`
    case 'lap':
      return `${value.lap}`
    case 'driver':
      return nameOf(value.driver)
    case 'team':
      return nameOf(value.team)
    case 'driver-lap':
      return `${nameOf(value.driver)}, lap ${value.lap}`
    case 'name':
      return WORDS[value.name] ?? value.name.replaceAll('-', ' ')
    case 'quote':
      return value.text
  }
}

function writeTime(ms: number): string {
  if (ms < 60_000) return `${(ms / 1000).toFixed(3)} s`
  const minutes = Math.floor(ms / 60_000)
  const seconds = ((ms % 60_000) / 1000).toFixed(3).padStart(6, '0')
  if (minutes < 60) return `${minutes}:${seconds}`
  return `${Math.floor(minutes / 60)}:${`${minutes % 60}`.padStart(2, '0')}:${seconds}`
}

function ordinal(place: number): string {
  const teen = place % 100 >= 11 && place % 100 <= 13
  const ending = teen ? 'th' : (['th', 'st', 'nd', 'rd'][place % 10] ?? 'th')
  return `${place}${ending}`
}
