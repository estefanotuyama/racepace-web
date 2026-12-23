import type { Evidence } from '@racepace/core/analysis'
import { type Claim, type EvidenceByRef, fillIn } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { Chevron } from '../ui'
import { EvidenceCard } from './EvidenceCard'
import { Steps } from './Steps'
import type { Ending, Exchange } from './useEngineer'
import { useFollow } from './useFollow'

const SOURCE = 'https://github.com/estefanotuyama/racepace'

type Props = {
  exchanges: readonly Exchange[]
  nameOf: (code: string) => string
  onShow: (view: View) => void
  onAskAgain: () => void
}

/** The conversation. Everything on it stands in the order it happened. */
export function Talk({ exchanges, nameOf, onShow, onAskAgain }: Props) {
  const last = exchanges.at(-1)
  const { scroller, words, isBehind, toLatest } = useFollow(last?.id)
  return (
    <div className="talk-frame">
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the keyboard has to be able to scroll it */}
      <div ref={scroller} className="talk" tabIndex={0} role="log" aria-live="off">
        <div ref={words} className="talk-words">
          {exchanges.map((exchange) => (
            <OneExchange
              key={exchange.id}
              {...{ exchange, nameOf, onShow }}
              onAskAgain={exchange === last ? onAskAgain : null}
            />
          ))}
        </div>
      </div>
      {isBehind && (
        <button type="button" className="button talk-latest" onClick={toLatest}>
          Latest <Chevron />
        </button>
      )}
      {/* Read out in whole sentences. The words above change many times a second. */}
      <p className="hidden" role="status">
        {last && spoken(last, nameOf)}
      </p>
    </div>
  )
}

type DayOver = 'visitor-limit' | 'budget-used'

/** The day is over for this visitor, or for everybody. Nothing they do now changes that. */
const DAY_OVER: Record<DayOver, { title: string; text: string }> = {
  'visitor-limit': {
    title: 'You’ve used your questions for now',
    text: 'RacePace is a free portfolio project. Its AI engineer runs on a small daily budget, shared so that everyone gets a turn.',
  },
  'budget-used': {
    title: 'No more questions for now',
    text: 'RacePace is a free portfolio project. Its AI engineer runs on a small daily budget, and visitors have used it up.',
  },
}
const KEEPS_WORKING = 'Replays, charts and results keep working.'

/** today at 21:00. The day of limits rarely ends at the visitor's own midnight. */
export function whenText(at: Date): string {
  const isToday = at.toDateString() === new Date().toDateString()
  const time = at.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  return `${isToday ? 'today' : 'tomorrow'} at ${time}`
}

const ENDINGS: Record<Exclude<Ending, DayOver>, { text: string; canRetry: boolean }> = {
  stopped: { text: 'Stopped.', canRetry: true },
  busy: { text: 'I was still busy with the question before.', canRetry: true },
  'too-long': {
    text: 'That took too long, so I stopped. A smaller question may work.',
    canRetry: true,
  },
  'too-many-questions': {
    text: 'That was the last question of this conversation. Start over to go on.',
    canRetry: false,
  },
  fault: {
    text: 'Something went wrong on my side, not with your question.',
    canRetry: true,
  },
  crowded: {
    text: 'Too many questions at the same moment. Try again in a minute.',
    canRetry: true,
  },
  offline: { text: 'The connection was lost. Try again, or check yours.', canRetry: true },
  'open-again': { text: 'Questions are open again.', canRetry: true },
}

function OneExchange(props: {
  exchange: Exchange
  nameOf: (code: string) => string
  onShow: (view: View) => void
  onAskAgain: (() => void) | null
}) {
  const { exchange, nameOf, onShow, onAskAgain } = props
  const { question, steps, evidence, claims, state, againAt } = exchange
  const isWorking = state === 'working'
  const isAnswered = state === 'answered'
  const cards = cardsUnder(claims, evidence)
  const isOver = state === 'visitor-limit' || state === 'budget-used'
  const ending = isWorking || isAnswered || isOver ? null : ENDINGS[state]
  return (
    <div className="exchange">
      <p className="asked">{question}</p>
      <Steps steps={steps} isWorking={isWorking && claims.length === 0} />
      {claims.map((claim, i) => {
        const isUnfinished = !isAnswered && i === claims.length - 1
        const card = cards[i]
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a claim keeps its place while it grows
          <div key={i} className="claim">
            {TAGS[claim.tag] && (
              <span className="claim-tag" data-tag={claim.tag}>
                {TAGS[claim.tag]}
              </span>
            )}
            <p>
              {inWords(claim, evidence, nameOf)}
              {isUnfinished && (isWorking ? <span className="pulse" /> : '…')}
            </p>
            {/* It waits for the end of its sentence, so it never pushes words that are being read. */}
            {card && !isUnfinished && (
              <EvidenceCard evidence={card} nameOf={nameOf} onShow={() => onShow(card.view)} />
            )}
          </div>
        )
      })}
      {isOver && againAt && (
        <div className="day-over">
          <b>{DAY_OVER[state].title}</b>
          <p>{DAY_OVER[state].text}</p>
          <p>
            You can ask again <b>{whenText(againAt)}</b>. {KEEPS_WORKING}
          </p>
          <a href={SOURCE} target="_blank" rel="noreferrer">
            See how it’s built
          </a>
        </div>
      )}
      {ending && (
        <p className="talk-ending">
          <span>{ending.text}</span>
          {ending.canRetry && onAskAgain && (
            <button type="button" className="button" onClick={onAskAgain}>
              Try again
            </button>
          )}
        </p>
      )}
    </div>
  )
}

/** What was only moved on the screen is there to see, so it needs no tag. */
const TAGS: Record<Claim['tag'], string | null> = {
  measured: 'Measured',
  inferred: 'Inferred',
  'cant-tell': 'Can’t tell',
  'on-screen': null,
}

function inWords(claim: Claim, evidence: EvidenceByRef, nameOf: (code: string) => string): string {
  const { text, unknown } = fillIn(claim.text, evidence, nameOf)
  // A reference that points at nothing means nothing to a visitor, so it is named for what it is.
  return unknown.reduce((words, reference) => words.replace(reference, '(figure missing)'), text)
}

/**
 * The card under each claim: the first calculation it rests on that no claim before it showed. The
 * official result is only looked up, so it gets a card only when nothing was calculated.
 */
function cardsUnder(claims: readonly Claim[], evidence: EvidenceByRef): (Evidence | undefined)[] {
  const shown = new Set<string>()
  const cards = claims.map((claim) => {
    const ref = claim.evidence.find(
      (one) => !shown.has(one) && evidence.has(one) && evidence.get(one)?.calculation !== 'facts',
    )
    if (ref) shown.add(ref)
    return ref ? evidence.get(ref) : undefined
  })
  if (shown.size > 0) return cards
  const lookedUp = claims.map(({ evidence: refs }) => refs.find((ref) => evidence.has(ref)))
  const at = lookedUp.findLastIndex((ref) => ref !== undefined)
  return cards.map((_, i) => (i === at ? evidence.get(lookedUp[i] ?? '') : undefined))
}

function spoken(exchange: Exchange, nameOf: (code: string) => string): string {
  const { steps, claims, evidence, state, againAt } = exchange
  if (state === 'working') return steps.at(-1) ?? 'Reading your question'
  if (state === 'visitor-limit' || state === 'budget-used') {
    const { title, text } = DAY_OVER[state]
    return `${title}. ${text} ${againAt ? `You can ask again ${whenText(againAt)}. ` : ''}${KEEPS_WORKING}`
  }
  if (state !== 'answered') return ENDINGS[state].text
  return claims
    .map((claim) => [TAGS[claim.tag], inWords(claim, evidence, nameOf)].filter(Boolean).join(': '))
    .join(' ')
}
