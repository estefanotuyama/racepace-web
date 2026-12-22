import { z } from 'zod'
import type { Evidence, Row, Value } from '../analysis'

/**
 * One sentence of an answer, with what kind of claim it is and what it rests on. `on-screen` only
 * says what the visitor now sees, so there is nothing behind it to check.
 */
export const claimSchema = z.strictObject({
  tag: z.enum(['measured', 'inferred', 'cant-tell', 'on-screen']),
  /**
   * The evidence behind it, by its short name alone. It comes before the sentence, because a model
   * that still has to name its evidence puts it at the end of the sentence.
   */
  evidence: z.array(z.string().regex(/^e\d+$/)),
  /** Figures are written as references such as {e1.by}. The page fills them in. */
  text: z.string().min(1).max(500),
})
export type Claim = z.infer<typeof claimSchema>

export const answerSchema = z.strictObject({ claims: z.array(claimSchema).min(1).max(6) })
export type Answer = z.infer<typeof answerSchema>

/** Evidence by its short name in this answer, such as e1. */
export type EvidenceByRef = ReadonlyMap<string, Evidence>

/**
 * The claims of an answer that is still being written, from the first words of each. A reference is
 * left out until it is whole, so nobody ever reads half of one.
 */
export function claimsSoFar(unfinished: unknown): Claim[] {
  const { claims } = (unfinished ?? {}) as { claims?: unknown }
  if (!Array.isArray(claims)) return []
  return claims.flatMap((claim) => {
    const { data } = claimSchema.safeParse(claim)
    const text = data?.text.replace(/\{[^{}]*$/, '').trimEnd()
    return data && text ? [{ ...data, text }] : []
  })
}

/** Anything in braces is meant as a reference, so a broken one is noticed. */
const REFERENCE = /\{([^{}]*)\}/g

/** Fills in the references. The ones that point at nothing are listed and left as they are. */
export function fillIn(
  text: string,
  evidence: EvidenceByRef,
  nameOf: (code: string) => string,
): { text: string; unknown: string[] } {
  const unknown: string[] = []
  const filled = text.replace(REFERENCE, (reference, path: string) => {
    const parts = path.split('.')
    const [ref = '', key = '', row, column] = parts
    const isWhole = parts.length === 2 || parts.length === 4
    const value = isWhole ? lookUp(evidence.get(ref), key, row, column) : null
    if (value) return write(value, nameOf)
    unknown.push(reference)
    return reference
  })
  // One that was never closed goes on to the next space.
  const leftOver = /\{\S*|\}/.exec(text.replace(REFERENCE, ''))
  return { text: filled, unknown: leftOver ? [...unknown, leftOver[0]] : unknown }
}

/**
 * How each row of a table is called: by its laps, such as 31-32, or by its first columns, as many
 * as it takes to tell the rows apart: VER, stop-34-PIA, pass-57-VER-PIA. Rows that stay the same
 * are all numbered, so a name without its number points at nothing and not at the wrong row.
 */
export function rowNames(rows: readonly Row[]): string[] {
  const laps = rows.map(({ from, to }) => (from && to ? `${codeOf(from)}-${codeOf(to)}` : ''))
  const byColumns = [1, 2, 3, 4].map((n) => rows.map((row) => firstColumns(row, n)))
  const tellsApart = (names: string[]) => !names.includes('') && new Set(names).size === rows.length
  const [one = [], ...more] = byColumns
  const found = [one, laps, ...more].find(tellsApart)
  return found ?? rows.map((row, i) => `${firstColumns(row, 4)}-${i + 1}`)
}

const firstColumns = (row: Row, n: number) =>
  Object.values(row)
    .slice(0, n)
    .flatMap((value) => codeOf(value) ?? [])
    .join('-')

function codeOf(value: Value | null | undefined): string | null {
  switch (value?.is) {
    case 'driver':
      return value.driver
    case 'team':
      return value.team
    case 'name':
      return value.name
    case 'lap':
      return `${value.lap}`
    default:
      return null
  }
}

/** `{e1.by}` is a value. `{e1.phases.31-32.gained}` and `{e1.result.VER.place}` are table cells. */
function lookUp(evidence: Evidence | undefined, key: string, row?: string, column?: string) {
  if (!evidence) return null
  const { outcome } = evidence
  if (row === undefined || column === undefined) return outcome.values[key] ?? null
  const rows = (outcome.found && outcome.tables[key]) || []
  return rows[rowNames(rows).indexOf(row)]?.[column] ?? null
}

/** Names that need more than their hyphens removed. */
const WORDS: Record<string, string> = {
  'same-laps': 'laps that were clean for both',
  'all-clean-laps': 'all clean laps of each driver, also when the other had none',
  'same-tyre': 'laps on the same tyre at a similar age',
  'too-close':
    'too close to call, because a difference this small can come from which laps are compared',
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
      return `“${value.text}”`
  }
}

function writeTime(ms: number): string {
  // Whole seconds are penalties. Nobody says 5.000.
  if (ms > 0 && ms < 60_000 && ms % 1000 === 0) return `${ms / 1000} s`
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
