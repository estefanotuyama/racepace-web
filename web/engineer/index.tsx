import { MAX_QUESTIONS } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { useRef, useState } from 'react'
import { Cross } from '../ui'
import type { Opening } from './opening'
import { Talk, whenText } from './Talk'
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
  /** Folded away, only the headline is left, over the picture. */
  isOpen: boolean
  setOpen: (isOpen: boolean) => void
}

export function EngineerPanel(props: Props) {
  const { opening, hint, readView, nameOf, onAsk, onView, onShow, isOpen, setOpen } = props
  const { exchanges, isBusy, ask, askAgain, stop, startOver } = useEngineer(onView)
  const [text, setText] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const isTalking = exchanges.length > 0
  const isFull = exchanges.filter((one) => !REFUSED.includes(one.state)).length >= MAX_QUESTIONS
  const againAt = exchanges.at(-1)?.againAt
  const isClosed = isFull || Boolean(againAt)

  function focusField() {
    // On a touch screen this would open the keyboard over the answer.
    if (matchMedia('(pointer: fine)').matches) field.current?.focus()
  }

  function send(question: string) {
    if (isBusy || isClosed || !question.trim()) return
    onAsk()
    ask(question.trim(), readView())
    focusField()
  }

  return (
    <section className="engineer" aria-label="Engineer" data-talking={isTalking}>
      <div className="engineer-head">
        <h2>{opening.title}</h2>
        {isTalking && (
          <button
            type="button"
            className="start-over"
            onClick={() => {
              startOver()
              focusField()
            }}
          >
            Start over
          </button>
        )}
        <button
          type="button"
          className={isOpen ? 'fold' : 'fold button button-ask'}
          aria-expanded={isOpen}
          aria-label={isOpen ? 'Hide the engineer' : undefined}
          title={isOpen ? 'Hide the engineer' : undefined}
          onClick={() => {
            setOpen(!isOpen)
            if (!isOpen) focusField()
          }}
        >
          {isOpen ? <Cross /> : isTalking ? 'Back to the engineer' : 'Ask the engineer'}
        </button>
      </div>
      {isTalking ? (
        <Talk
          {...{ exchanges, nameOf, onShow }}
          onAskAgain={() => {
            onAsk()
            askAgain(readView())
            focusField()
          }}
        />
      ) : (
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
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          if (isBusy || isClosed || !text.trim()) return
          send(text)
          setText('')
        }}
      >
        <textarea
          ref={field}
          rows={1}
          aria-label="Question"
          placeholder={
            againAt
              ? `Ask again ${whenText(againAt)}`
              : isFull
                ? 'That was the last question. Start over to go on'
                : isTalking
                  ? 'Reply, or ask something else'
                  : hint
          }
          maxLength={500}
          disabled={isClosed}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            // Enter also confirms a word in keyboards that suggest characters.
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }}
        />
        {/* One button, so nothing moves and the keyboard stays where it is. */}
        <button
          type={isBusy ? 'button' : 'submit'}
          className={isBusy ? 'button' : 'button button-ask'}
          disabled={!isBusy && (isClosed || !text.trim())}
          onClick={(event) => {
            if (!isBusy) return
            // Stopping turns this back into the button that sends, before the press is over.
            event.preventDefault()
            stop()
          }}
        >
          {isBusy ? 'Stop' : 'Ask'}
        </button>
      </form>
    </section>
  )
}

/** The server did not take these questions, so they do not count. */
const REFUSED: readonly Exchange['state'][] = [
  'busy',
  'crowded',
  'visitor-limit',
  'budget-used',
  'open-again',
]
