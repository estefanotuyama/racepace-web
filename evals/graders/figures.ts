const WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
]
const ORDINALS = [
  '',
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
]

const REFERENCE = /\{[^}]*\}/g
/** "Lap 40", "laps 40 to 58", "Q3", "round 19", "sector 1", "turn 5", "car 44" and years. */
const NAMES =
  /\b(?:laps?|voltas?|rounds?|turns?|corners?|sectors?|segments?|cars?|formula|stints?|practice|phase)[\s-]+\d+(?:(?:\s*(?:-|–|to|and|through|,)\s*)\d+)*|\bQ[123]\b|\bF1\b|\b20\d\d\b/gi
const NUMBER_WORD = WORDS.join('|')
const MEASURED = `(?:${NUMBER_WORD})[- ](?:\\w+[- ])?(?:seconds?|tenths?|hundredths?|thousandths?|points?)`
const FIGURE = new RegExp(`\\d+(?:[.,:]\\d+)*|\\b(?:${MEASURED})\\b`, 'gi')

/**
 * Figures the model wrote itself instead of pointing at evidence: everything in digits, and times
 * and points in words. Small counts and places in words are allowed when they are right, which
 * counts.ts checks.
 */
export function typedFigures(text: string): string[] {
  const rest = text.replace(REFERENCE, ' ').replace(NAMES, ' ')
  return [...rest.matchAll(FIGURE)].map(([figure]) => figure)
}

export type Spoken = {
  kind: 'stops' | 'place' | 'difference' | 'other'
  number: number
  /** Where it is in the text. */
  at: number
  text: string
}

const COUNTED = new RegExp(
  `\\b(${NUMBER_WORD})[- ]((?:\\w+[- ])?)(stops?|stopper|laps?(?! times?)|places?|positions?|wins?)\\b`,
  'gi',
)
const STOPPED = /\bstopped (?:only |just )?(once|twice)\b/gi
const PLACED = new RegExp(
  `\\b(?:finish(?:ed|es|ing)?|came|ended(?: up)?|started|classified|was|is)\\s+(?:in\\s+)?(${ORDINALS.slice(1).join('|')})\\b(?!\\s+(?:to|of|stop|stint|lap|half|run|sector|phase|part|round|time))`,
  'gi',
)

/** Small counts and places written as words: "one stop", "stopped twice", "finished second". */
export function spokenCounts(text: string): Spoken[] {
  const lower = (word: string | undefined) => word?.toLowerCase() ?? ''
  const counted = [...text.matchAll(COUNTED)].map((match) => ({
    kind: kindOf(match[2] ?? '', match[3] ?? ''),
    number: WORDS.indexOf(lower(match[1])),
    at: match.index,
    text: match[0],
  }))
  const stopped = [...text.matchAll(STOPPED)].map((match) => ({
    kind: 'stops' as const,
    number: lower(match[1]) === 'once' ? 1 : 2,
    at: match.index,
    text: match[0],
  }))
  const placed = [...text.matchAll(PLACED)].map((match) => ({
    kind: 'place' as const,
    number: ORDINALS.indexOf(lower(match[1])),
    at: match.index,
    text: match[0],
  }))
  return [...counted, ...stopped, ...placed]
}

function kindOf(between: string, what: string): Spoken['kind'] {
  if (/more|fewer|extra|less/i.test(between)) return 'difference'
  return /^stop/i.test(what) ? 'stops' : 'other'
}

/** References piled up after the sentence instead of being part of it. */
export function hasLooseReferences(text: string): boolean {
  return /[.!?]\s*(?:\{[^}]*\}[\s,;]*)+$/.test(text) || /^\s*(?:\{[^}]*\}\s*)+$/.test(text)
}

/** Every time in a text, in milliseconds: "0.257 s", "20.6 seconds", "1:27.470". */
export function timesIn(text: string): number[] {
  const clock = [...text.matchAll(/(\d+):(\d{2}(?:\.\d+)?)/g)].map(
    ([, minutes, seconds]) => (Number(minutes) * 60 + Number(seconds)) * 1000,
  )
  const plain = [...text.matchAll(/(?<![:\d])(\d+(?:\.\d+)?)[\s-]*(?:s|secs?|seconds?)\b/gi)].map(
    ([, seconds]) => Number(seconds) * 1000,
  )
  return [...clock, ...plain].map(Math.round)
}

/** Whether a whole number appears as digits, a word or a place: 1, one, once, 1st, first. */
export function saysNumber(text: string, number: number): boolean {
  const once = ['', 'once', 'twice'][number]
  const words = [WORDS[number], ORDINALS[number], once].filter(Boolean)
  const digits = `(?<![\\d.:])${number}(?:st|nd|rd|th)?(?![\\d:]|\\.\\d)`
  return new RegExp([digits, ...words.map((word) => `\\b${word}\\b`)].join('|'), 'i').test(text)
}

/** Whether a text calls the first faster than the second, and nowhere the other way around. */
export function saysFaster(text: string, first: string, second: string): boolean {
  const isFaster = claims(text, first, second, 'faster|quicker|stronger|edge|advantage|better pace')
  const isReversed = claims(text, second, first, 'faster|quicker|stronger')
  return (
    (isFaster || claims(text, second, first, 'slower')) &&
    !isReversed &&
    !claims(text, first, second, 'slower')
  )
}

/**
 * Whether a clause says `words` about `who`, without naming the other one in between, and without
 * a "not" in front: "the win does not show that Piastri was faster" says nothing of the kind.
 */
function claims(text: string, who: string, other: string, words: string): boolean {
  // A full stop between digits belongs to the figure.
  const clauses = text.split(/[;:,\n]|\.(?!\d)/)
  return clauses.some((clause) => {
    const found = new RegExp(
      `${who}(?![’']s?\\s+(?:stop|win|penalty))(.*?)\\b(?:${words})\\b`,
      'i',
    ).exec(clause)
    if (!found) return false
    const upToHere = clause.slice(0, found.index + found[0].length)
    const denied = /\b(?:not|never|no|whether|if)\b|n[’']t\b/i.test(upToHere)
    const between = found[1] ?? ''
    return !denied && !between.includes(other) && !/\bthan\b/i.test(between)
  })
}
