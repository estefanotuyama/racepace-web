import { GROUPS } from './cases'
import type { Run, Try } from './run'

/** The checks every answer must pass. The rest are about the question. */
const ALWAYS = [
  'figures come from evidence',
  'references exist',
  'plain words',
  'references are in the sentence',
  'claims rest on evidence',
]

/** The answer is what it should be, whether or not it is backed up. */
const isRight = ({ grades }: Try) => grades.every(({ name, pass }) => pass || ALWAYS.includes(name))
/** Every figure and claim points at evidence. */
const isBacked = ({ grades }: Try) =>
  grades.every(({ name, pass }) => pass || !(ALWAYS.includes(name) || name === 'answers at all'))

/** A run as text: how often each group is right, and what went wrong most. */
export function summarise(run: Run): string {
  const lines = [
    `${run.who} on ${run.model}, ${run.tries} tries`,
    '',
    'group              | right | right every time | backed by evidence',
  ]
  const row = (name: string, questions: Run['questions']) => {
    const tries = questions.flatMap((question) => question.tries)
    if (!tries.length) return
    const asked = questions.filter((question) => question.tries.length)
    const share = (count: number, of: number) => `${Math.round((100 * count) / of)}%`
    const steady = asked.filter((question) => question.tries.every(isRight)).length
    lines.push(
      [
        name.padEnd(18),
        share(tries.filter(isRight).length, tries.length).padStart(5),
        `${steady} of ${asked.length}`.padStart(16),
        share(tries.filter(isBacked).length, tries.length).padStart(18),
      ].join(' | '),
    )
  }
  for (const group of GROUPS) {
    row(
      group,
      run.questions.filter((question) => question.group === group),
    )
  }
  row('ALL', run.questions)

  const tries = run.questions.flatMap((question) => question.tries)
  const failed = new Map<string, number>()
  for (const { grades } of tries) {
    for (const { name, pass } of grades) if (!pass) failed.set(name, (failed.get(name) ?? 0) + 1)
  }
  lines.push('', 'what failed most:')
  for (const [name, times] of [...failed].sort(([, x], [, y]) => y - x).slice(0, 12)) {
    lines.push(`${`${times}`.padStart(4)}  ${name}`)
  }

  const usd = tries.reduce((sum, { spending }) => sum + spending.usd, 0)
  const seconds = tries.map((one) => one.seconds).sort((x, y) => x - y)
  const payers = new Map<string, number>()
  for (const { spending } of tries) {
    for (const [payer, calls] of Object.entries(spending.payers)) {
      payers.set(payer, (payers.get(payer) ?? 0) + calls)
    }
  }
  lines.push(
    '',
    `$${usd.toFixed(3)} at full price, $${(usd / tries.length).toFixed(5)} an answer, plus $${run.judge.usd.toFixed(3)} for the judge`,
    `calls paid by: ${[...payers].map(([payer, calls]) => `${payer} ${calls}`).join(', ')}`,
    `${seconds[Math.floor(seconds.length / 2)]} s typical, ${seconds.at(-1)} s at most`,
  )
  return lines.join('\n')
}
