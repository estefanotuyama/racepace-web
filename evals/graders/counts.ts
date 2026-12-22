import type { Row } from '@racepace/core/analysis'
import type { EvidenceByRef } from '@racepace/core/protocol'
import { type Spoken, spokenCounts } from './figures'

/** What the evidence says about each name, as it is written in the answer. */
type Known = {
  stops: Map<string, number>
  places: Map<string, Set<number>>
  /** Every count there is, for what belongs to nobody in particular. */
  counts: Set<number>
}

/**
 * Small counts and places written as words that the evidence does not back up, for the driver they
 * are about: "Piastri made two stops" is wrong when he made one, even if somebody else made two.
 */
export function wrongCounts(
  text: string,
  evidence: EvidenceByRef,
  nameOf: (code: string) => string,
): string[] {
  const known = whatIsKnown(evidence, nameOf)
  return spokenCounts(text)
    .filter((spoken) => !isDenied(text, spoken) && !isBacked(text, spoken, known))
    .map((spoken) => spoken.text)
}

function isBacked(text: string, spoken: Spoken, known: Known): boolean {
  const { kind, number } = spoken
  switch (kind) {
    case 'stops':
      return subjects(text, spoken, [...known.stops.keys()]).some(
        (who) => known.stops.get(who) === number,
      )
    case 'place':
      return subjects(text, spoken, [...known.places.keys()]).some((who) =>
        known.places.get(who)?.has(number),
      )
    case 'difference': {
      const stops = [...known.stops.values()]
      return stops.some((x) => stops.some((y) => x - y === number))
    }
    case 'other':
      return known.counts.has(number)
  }
}

/** "He did not make two stops" is right to say when there was one. */
function isDenied(text: string, { at }: Spoken): boolean {
  const clause =
    text
      .slice(0, at)
      .split(/[.;:,\n]/)
      .at(-1) ?? ''
  return /\b(?:not|never|no|without|rather than|instead of)\b|n[’']t\b/i.test(clause)
}

/** Who it is about: the closest name before it in the sentence, or else around it. */
function subjects(text: string, { at }: Spoken, names: string[]): string[] {
  const start = Math.max(
    ...['. ', '; ', '\n', '! ', '? '].map((end) => text.lastIndexOf(end, at)),
    0,
  )
  const before = named(text.slice(start, at), names)
  const closest = before.at(-1)
  if (closest) {
    // "Hamilton lost to Verstappen and finished second" is still about Hamilton.
    const between = text.slice(start, at).slice(closest.at + closest.name.length)
    const first = before[0]
    return /\b(?:and|but|then)\b|,/.test(between) && first
      ? [closest.name, first.name]
      : [closest.name]
  }
  const after = named(text.slice(at).split(/[.;\n]/)[0] ?? '', names)[0]
  const earlier = named(text.slice(0, start), names).at(-1)
  return [after, earlier].flatMap((found) => (found ? [found.name] : []))
}

function named(text: string, names: string[]): { name: string; at: number }[] {
  return names
    .flatMap((name) => {
      const found: { name: string; at: number }[] = []
      for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
        found.push({ name, at })
      }
      return found
    })
    .sort((x, y) => x.at - y.at)
}

function whatIsKnown(evidence: EvidenceByRef, nameOf: (code: string) => string): Known {
  const known: Known = { stops: new Map(), places: new Map(), counts: new Set() }
  const place = (who: Row[string] | undefined, where: Row[string] | undefined) => {
    if (where?.is !== 'place' || (who?.is !== 'driver' && who?.is !== 'team')) return
    const name = nameOf(who.is === 'driver' ? who.driver : who.team)
    known.places.set(name, (known.places.get(name) ?? new Set()).add(where.place))
  }
  for (const { outcome } of evidence.values()) {
    const { values } = outcome
    place(values.first, values.firstPlace)
    place(values.second, values.secondPlace)
    const rows = [values, ...(outcome.found ? Object.values(outcome.tables).flat() : [])]
    for (const row of rows) {
      for (const value of Object.values(row)) {
        if (value?.is === 'count') known.counts.add(value.count)
        place(row.driver ?? row.team, value)
      }
      if (row.driver?.is === 'driver' && row.stops?.is === 'count') {
        known.stops.set(nameOf(row.driver.driver), row.stops.count)
      }
    }
  }
  return known
}
