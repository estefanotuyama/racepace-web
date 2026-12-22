import { type Claim, fillIn, MAX_QUESTIONS } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { EvidenceCard } from './EvidenceCard'
import type { Opening } from './opening'
import { type Exchange, useEngineer } from './useEngineer'
import './engineer.css'

export {
  type Opening,
  openingOf,
  practiceOpening,
  qualifyingOpening,
  seasonOpening,
} from './opening'

type Props = {
  opening: Opening
  /** In the empty question box. */
  hint: string
  /** What is on screen when a question is asked. */
  readView: () => View
  nameOf: (code: string) => string
  /** A question starts, so the engineer may move the screen until the visitor touches it. */
  onAsk: () => void
  onView: (view: View) => void
  /** The visitor pressed a result, so it is shown whatever happened before. */
  onShow: (view: View) => void
}

export function EngineerPanel(props: Props) {
  const { opening, hint, readView, nameOf, onAsk, onView, onShow } = props
  const { exchanges, isBusy, ask, stop } = useEngineer(onView)
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const isFull = exchanges.filter((one) => !isRefused(one)).length >= MAX_QUESTIONS

  useEffect(() => {
    if (exchanges.length) end.current?.scrollIntoView({ block: 'nearest' })
  }, [exchanges])

  function send(question: string) {
    if (isBusy || isFull || !question.trim()) return
    onAsk()
    void ask(question.trim(), readView())
    setText('')
  }

  return (
    <section className="engineer" aria-label="Engineer">
      <h2>{opening.title}</h2>
      {exchanges.length === 0 ? (
        <>
          <p className="quiet">{opening.text}</p>
          <ul className="questions">
            {opening.questions.map((question) => (
              <li key={question}>
                <button type="button" onClick={() => send(question)}>
                  {question}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="talk" aria-live="polite">
          {exchanges.map((exchange, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: exchanges are only ever added at the end
            <Talk key={i} {...{ exchange, nameOf, onShow }} />
          ))}
          <div ref={end} />
        </div>
      )}
      <form
        onSubmit={(event: FormEvent) => {
          event.preventDefault()
          send(text)
        }}
      >
        <input
          aria-label="Question"
          placeholder={
            isFull
              ? 'That was the last question. Reload to start again'
              : exchanges.length
                ? 'Reply, or ask something else'
                : hint
          }
          maxLength={500}
          disabled={isFull}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        {isBusy ? (
          <button type="button" className="button" onClick={stop}>
            Stop
          </button>
        ) : (
          <button type="submit" className="button button-ask" disabled={isFull || !text.trim()}>
            Ask
          </button>
        )}
      </form>
    </section>
  )
}

/** The server did not take the question, so it does not count. */
const isRefused = ({ ended }: Exchange) =>
  ended === 'busy' || ended === 'crowded' || ended === 'visitor-limit' || ended === 'budget-used'

const ENDINGS: Record<NonNullable<Exchange['ended']>, string> = {
  stopped: 'Stopped.',
  busy: 'I was still busy with the question before. Ask again.',
  'too-long': 'That took too long, so I stopped. Try a smaller question.',
  'too-many-questions': 'That was the last question of this conversation.',
  fault: 'Something went wrong on my side. Try again.',
  'visitor-limit': 'That was your last question for today. Everything else keeps working.',
  crowded: 'Too many questions at the same moment. Try again in a minute.',
  'budget-used':
    'Today’s budget for questions is used up. Everything else keeps working. Come back tomorrow.',
  offline: 'I could not be reached. Check your connection and try again.',
}

function Talk(props: {
  exchange: Exchange
  nameOf: (code: string) => string
  onShow: (view: View) => void
}) {
  const { exchange, nameOf, onShow } = props
  const { question, evidence, found, answer, ended } = exchange
  const shown = answer ? mainEvidence(answer.claims, exchange) : found.at(-1)
  const card = shown ? evidence.get(shown) : undefined
  return (
    <>
      <p className="asked">{question}</p>
      {answer?.claims.map((claim) => (
        <div key={claim.text} className="claim">
          <span className="claim-tag" data-tag={claim.tag}>
            {TAGS[claim.tag]}
          </span>
          <p>{fillIn(claim.text, evidence, nameOf).text}</p>
        </div>
      ))}
      {!answer && !ended && (
        <p className="quiet">{found.length ? 'Reading the result' : 'Looking at the data'}</p>
      )}
      {card && <EvidenceCard evidence={card} nameOf={nameOf} onShow={() => onShow(card.view)} />}
      {ended && <p role="status">{ENDINGS[ended]}</p>}
    </>
  )
}

const TAGS: Record<Claim['tag'], string> = {
  measured: 'Measured',
  inferred: 'Inferred',
  'cant-tell': 'Can’t tell',
}

/** The first thing the first claim rests on that was calculated, not just looked up. */
function mainEvidence(claims: readonly Claim[], { evidence }: Exchange): string | undefined {
  const cited = claims.flatMap((claim) => claim.evidence)
  const isCalculated = (ref: string) => evidence.get(ref)?.calculation !== 'facts'
  return cited.find(isCalculated) ?? cited[0]
}
