import type { Evidence, Row } from '@racepace/core/analysis'
import { type EngineerEvent, rowNames, write } from '@racepace/core/protocol'
import { applyCommand, type Command, commandSchema, type View } from '@racepace/core/view'

/** After this many calculations an answer has to do with what it has. */
export const MAX_CALCULATIONS = 8

/** What one answer has in hand: the evidence so far, and what is on screen. */
export type Desk = {
  readonly evidence: ReadonlyMap<string, Evidence>
  readonly view: View
  /** Says in plain words what is being looked up. */
  step(words: string): void
  /** Keeps the evidence and describes it to the model. The same question keeps its short name. */
  keep(evidence: Evidence): string
  /** Everything in hand, the way the model read it, but with names people know. */
  describe(nameOf: (code: string) => string): string
  /** Changes the screen, or says which command does not work here. */
  show(commands: readonly Command[]): string
}

/**
 * `earlier` is the evidence of the turns before, so e1 means the same thing all along. `tell` hears
 * of every result and every change of the screen as it happens.
 */
export function openDesk(
  start: View,
  earlier: ReadonlyMap<string, Evidence> = new Map(),
  tell: (event: EngineerEvent) => void = () => {},
): Desk {
  const kept = new Map(earlier)
  let view = start
  return {
    evidence: kept,
    get view() {
      return view
    },
    step: (text) => tell({ type: 'step', text }),
    keep(evidence) {
      const known = [...kept].find(([, other]) => other.id === evidence.id)
      if (!known && kept.size - earlier.size >= MAX_CALCULATIONS) {
        return `Limit reached: ${MAX_CALCULATIONS} calculations for one answer. Answer with what you have.`
      }
      const ref = known?.[0] ?? `e${kept.size + 1}`
      kept.set(ref, evidence)
      tell({ type: 'evidence', ref, evidence })
      return describe(ref, evidence)
    },
    describe: (nameOf) => [...kept].map(([ref, one]) => describe(ref, one, nameOf)).join('\n\n'),
    show(commands) {
      let next: View = view
      for (const command of commands) {
        const checked = commandSchema.safeParse(command)
        if (!checked.success) {
          return `${checked.error.issues.map((issue) => issue.message).join('. ')}. Nothing changed.`
        }
        const changed = applyCommand(next, command)
        if (!changed) return `${command.do} does not work on this page. Nothing changed.`
        next = changed
      }
      view = next
      tell({ type: 'view', view })
      return `On screen now: ${JSON.stringify(view)}`
    },
  }
}

/** Evidence as compact text. Every value has the reference that puts it in a sentence. */
function describe(
  ref: string,
  { calculation, asked, lapsUsed, lapsLeftOut, outcome }: Evidence,
  nameOf?: (code: string) => string,
): string {
  const who = asked.names.map((name) => nameOf?.(name) ?? name).join(', ')
  const lines = [`${ref}, ${calculation}: ${who || 'everyone'}`]
  if (asked.laps) lines.push(`laps ${asked.laps.join(' to ')}`)
  if (asked.rules.length) lines.push(`rules ${asked.rules.join(', ')}`)
  if (lapsUsed.length) lines.push(`laps used: ${ranges(lapsUsed)}`)
  if (lapsLeftOut.length) {
    const reasons = [...new Set(lapsLeftOut.map(({ reason }) => reason))]
    const listed = reasons.map((reason) => {
      const laps = lapsLeftOut.filter((left) => left.reason === reason).map(({ lap }) => lap)
      return `${write({ is: 'name', name: reason })} ${ranges(laps)}`
    })
    lines.push(`laps left out: ${listed.join('; ')}`)
  }
  if (!outcome.found) {
    lines.push(`CAN'T TELL: ${write({ is: 'name', name: outcome.reason })}`)
  }
  for (const [key, value] of Object.entries(outcome.values)) {
    lines.push(`{${ref}.${key}} = ${value ? write(value, nameOf) : 'unknown or nobody'}`)
  }
  for (const [key, rows] of Object.entries(outcome.found ? outcome.tables : {})) {
    lines.push(...table(ref, key, rows, nameOf))
  }
  return lines.join('\n')
}

function table(ref: string, key: string, rows: Row[], nameOf?: (code: string) => string): string[] {
  const [first] = rows
  if (!first) return [`${key}: none`]
  const columns = Object.keys(first)
  const names = rowNames(rows)
  // The model copies this example, so it has to be a cell with a figure in it.
  const example = columns.findLast((column) => first[column] && first[column].is !== 'driver')
  return [
    `${key}, cite a cell as {${ref}.${key}.${names[0]}.${example}}`,
    ['', ...columns].join(' | '),
    ...rows.map((row, i) =>
      [names[i], ...columns.map((column) => (row[column] ? write(row[column], nameOf) : '-'))].join(
        ' | ',
      ),
    ),
  ]
}

/** 1, 2, 3, 7 becomes "1-3, 7". */
function ranges(laps: readonly number[]): string {
  const found: [number, number][] = []
  for (const lap of laps) {
    const last = found.at(-1)
    if (last && last[1] === lap - 1) last[1] = lap
    else found.push([lap, lap])
  }
  return found.map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`)).join(', ')
}
