import { type Claim, fillIn } from '@racepace/core/protocol'
import type { Reply } from '@racepace/engineer/agent'
import type { Case, Check } from '../cases'
import { hasLooseReferences, saysNumber, timesIn, typedFigures } from './figures'
import type { Judge } from './judge'

export { type Judge, openJudge } from './judge'

export type Grade = {
  /** What was checked, short enough for a column. */
  name: string
  pass: boolean
  /** What was found, when it did not pass. */
  why?: string
}

type Said = { reply: Reply; text: string; judge: Judge; question: string }

/** Each claim the way a visitor reads it. */
export const written = (reply: Reply, nameOf: (code: string) => string): string[] =>
  reply.answer.claims.map((claim) => fillIn(claim.text, reply.desk.evidence, nameOf).text)

function readable(reply: Reply, nameOf: (code: string) => string): string {
  return written(reply, nameOf).join('\n')
}

/** Every rule that holds for any answer, then what this question asks for. */
export async function grade(
  { checks, turns }: Case,
  reply: Reply,
  nameOf: (code: string) => string,
  judge: Judge,
): Promise<Grade[]> {
  const said: Said = { reply, text: readable(reply, nameOf), judge, question: turns.at(-1) ?? '' }
  const asked: Grade[] = []
  for (const check of checks) asked.push(await one(check, said))
  return [...always(reply, said.text), await agrees(reply, said.text, nameOf, judge), ...asked]
}

/** Whether everything the answer states is what its evidence and the screen show. */
async function agrees(
  { desk }: Reply,
  text: string,
  nameOf: (code: string) => string,
  judge: Judge,
): Promise<Grade> {
  const mistakes = desk.evidence.size ? await judge.mistakes(desk, nameOf, text) : []
  return { name: 'agrees with the evidence', pass: mistakes.length === 0, why: mistakes.join(' ') }
}

/** Names from our code. A visitor does not know them. */
const OUR_WORDS = /size-changes|same-laps|all-clean-laps|too-few-laps|not-green|no-shared-laps/i

function always({ answer, desk, calls }: Reply, text: string): Grade[] {
  const typed = answer.claims.flatMap(({ text }) => typedFigures(text))
  const broken = answer.claims.flatMap(
    ({ text }) => fillIn(text, desk.evidence, (code) => code).unknown,
  )
  const loose = answer.claims.filter(({ text }) => hasLooseReferences(text))
  const hasShown = calls.some((call) => call.tool === 'show_view')
  const rests: Record<Claim['tag'], (evidence: readonly string[]) => boolean> = {
    measured: (evidence) => evidence.length > 0,
    inferred: (evidence) => evidence.length > 0,
    'cant-tell': () => true,
    'on-screen': () => hasShown,
  }
  const unsupported = answer.claims.filter(
    ({ tag, evidence }) => evidence.some((ref) => !desk.evidence.has(ref)) || !rests[tag](evidence),
  )
  return [
    { name: 'figures come from evidence', pass: typed.length === 0, why: typed.join(', ') },
    { name: 'references exist', pass: broken.length === 0, why: broken.join(', ') },
    {
      name: 'plain words',
      pass: !OUR_WORDS.test(text),
      why: OUR_WORDS.exec(text)?.[0] ?? '',
    },
    { name: 'references are in the sentence', pass: loose.length === 0, why: loose[0]?.text ?? '' },
    {
      name: 'claims rest on evidence',
      pass: unsupported.length === 0,
      why: unsupported[0]?.text ?? '',
    },
  ]
}

async function one(check: Check, { reply, text, judge, question }: Said): Promise<Grade> {
  const tags = reply.answer.claims.map((claim) => claim.tag)
  if ('says' in check) {
    switch (check.says) {
      case 'time': {
        const found = timesIn(text)
        const near = (ms: number) => found.some((time) => Math.abs(time - ms) <= check.within)
        return {
          name: `says ${check.ms.map((ms) => ms / 1000).join(' or ')} s`,
          pass: check.ms.some(near),
          why: `times said: ${found.map((ms) => ms / 1000).join(', ') || 'none'}`,
        }
      }
      case 'number':
        return {
          name: `says ${check.number}`,
          pass: saysNumber(text, check.number),
          why: 'not said',
        }
      case 'text':
        return { name: `says ${check.pattern}`, pass: check.pattern.test(text), why: 'not said' }
    }
  }
  if ('never' in check) {
    return {
      name: `never says ${check.never}`,
      pass: !check.never.test(text),
      why: check.never.exec(text)?.[0] ?? '',
    }
  }
  if ('hasClaim' in check) {
    return {
      name: `has a ${check.hasClaim} claim`,
      pass: tags.includes(check.hasClaim),
      why: tags.join(', '),
    }
  }
  if ('onlyClaims' in check) {
    return {
      name: `only ${check.onlyClaims} claims`,
      pass: tags.every((tag) => tag === check.onlyClaims),
      why: tags.join(', '),
    }
  }
  if ('view' in check) {
    const { view } = reply.desk
    return {
      name: `shows ${JSON.stringify(check.view)}`,
      pass: includes(view, check.view),
      why: JSON.stringify(view),
    }
  }
  if ('called' in check) {
    const calls = reply.calls.filter((call) => call.tool === check.called)
    return {
      name: `calls ${check.called}${check.with ? ` with ${JSON.stringify(check.with)}` : ''}`,
      pass: calls.some((call) => includes(call.input, check.with ?? {})),
      why: JSON.stringify(calls.length ? calls : reply.calls.map((call) => call.tool)),
    }
  }
  if ('mostCalculations' in check) {
    return {
      name: `at most ${check.mostCalculations} calculations`,
      pass: reply.desk.evidence.size <= check.mostCalculations,
      why: `${reply.desk.evidence.size} calculations`,
    }
  }
  if ('mostCalls' in check) {
    return {
      name: `at most ${check.mostCalls} calls`,
      pass: reply.calls.length <= check.mostCalls,
      why: `${reply.calls.length} calls`,
    }
  }
  const name = `judge: ${check.judge}`
  const verdict = await judge.ask(check.judge, question, text)
  return { name, pass: verdict.yes, why: verdict.because }
}

/** Whether everything in `part` is in `whole`. The order inside lists does not matter. */
function includes(whole: unknown, part: unknown): boolean {
  if (Array.isArray(part)) {
    if (!Array.isArray(whole) || whole.length !== part.length) return false
    return part.every((item) => whole.some((other) => includes(other, item)))
  }
  if (part !== null && typeof part === 'object') {
    if (whole === null || typeof whole !== 'object') return false
    return Object.entries(part).every(([key, value]) =>
      includes((whole as Record<string, unknown>)[key], value),
    )
  }
  return whole === part
}
