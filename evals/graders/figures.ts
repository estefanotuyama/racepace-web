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
const MEASURED = `(?:${NUMBER_WORD}|half an?)[- ](?:\\w+[- ])?(?:seconds?|points?)|(?:${NUMBER_WORD}|half an?|an?)[- ](?:\\w+[- ])?(?:tenths?|hundredths?|thousandths?)`
const FIGURE = new RegExp(`\\d+(?:[.,:]\\d+)*|\\b(?:${MEASURED})\\b`, 'gi')

/**
 * Figures the model wrote itself instead of pointing at evidence: everything in digits, and times
 * and points in words. Small counts and places in words are allowed. Whether they are right is for
 * the judge, who sees the evidence.
 */
export function typedFigures(text: string): string[] {
  const rest = text.replace(REFERENCE, ' ').replace(NAMES, ' ')
  return [...rest.matchAll(FIGURE)].map(([figure]) => figure)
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
