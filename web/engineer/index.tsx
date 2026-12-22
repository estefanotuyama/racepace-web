import { MAX_QUESTIONS } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { useRef, useState } from 'react'
import { Cross } from '../ui'
import type { Opening } from './opening'
import { Talk } from './Talk'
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
  const isFull = exchanges.filter((one) => !isRefused(one)).length >= MAX_QUESTIONS

  function focusField() {
    // On a touch screen this would open the keyboard over the answer.
    if (matchMedia('(pointer: fine)').matches) field.current?.focus()
  }

  function send(question: string) {
    if (isBusy || isFull || !question.trim()) return
    onAsk()
    ask(question.trim(), readView())
    focusField()
  }

  return (
    <section className="engineer" aria-label="Engineer" data-talking={isTalking}>
      <div className="engineer-head">
        <h2>{opening.title}</h2>
        {isTalking && isOpen && (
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
          if (isBusy || isFull || !text.trim()) return
          send(text)
          setText('')
        }}
      >
        <textarea
          ref={field}
          rows={1}
          aria-label="Question"
          placeholder={
            isFull
              ? 'That was the last question. Start over to go on'
              : isTalking
                ? 'Reply, or ask something else'
                : hint
          }
          maxLength={500}
          disabled={isFull}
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
          disabled={!isBusy && (isFull || !text.trim())}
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

/** The server did not take the question, so it does not count. */
const isRefused = ({ state }: Exchange) =>
  state === 'busy' || state === 'crowded' || state === 'visitor-limit' || state === 'budget-used'
