import {
  type Answer,
  type EngineerEvent,
  type EvidenceByRef,
  eventSchema,
  refusalSchema,
} from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { useEffect, useRef, useState } from 'react'

type Ending =
  | Extract<EngineerEvent, { type: 'ended' }>['because']
  | 'stopped'
  | 'busy'
  | 'visitor-limit'
  | 'budget-used'
  | 'crowded'
  | 'offline'

export type Exchange = {
  question: string
  /** Everything found so far in the conversation, by its short name. */
  evidence: EvidenceByRef
  /** The short names of what was found for this question, newest last. */
  found: readonly string[]
  answer: Answer | null
  /** Why there is no answer. */
  ended: Ending | null
}

/** Asks the engineer, and hands on every view it wants to show while it works. */
export function useEngineer(onView: (view: View) => void) {
  const [exchanges, setExchanges] = useState<readonly Exchange[]>([])
  const work = useRef<AbortController | null>(null)
  // Only an accepted question starts a conversation on the server.
  const hasConversation = useRef(false)
  useEffect(() => () => work.current?.abort(), [])
  const last = exchanges.at(-1)
  const isBusy = last !== undefined && !last.answer && !last.ended

  const change = (update: (exchange: Exchange) => Exchange) =>
    setExchanges((all) => all.map((one, i) => (i === all.length - 1 ? update(one) : one)))

  function hear(event: EngineerEvent) {
    switch (event.type) {
      case 'evidence':
        onView(event.evidence.view)
        return change((exchange) => ({
          ...exchange,
          evidence: new Map(exchange.evidence).set(event.ref, event.evidence),
          found: [...exchange.found.filter((ref) => ref !== event.ref), event.ref],
        }))
      case 'view':
        return onView(event.view)
      case 'answer':
        return change((exchange) => ({ ...exchange, answer: event.answer }))
      case 'ended':
        return change((exchange) => ({ ...exchange, ended: event.because }))
    }
  }

  async function ask(question: string, view: View) {
    const evidence = last?.evidence ?? new Map()
    setExchanges((all) => [...all, { question, evidence, found: [], answer: null, ended: null }])
    const stop = new AbortController()
    work.current = stop
    try {
      const response = await fetch('/api/questions', {
        method: 'POST',
        body: JSON.stringify({ text: question, view, startsOver: !hasConversation.current }),
        signal: stop.signal,
      })
      if (response.status === 409) {
        return change((exchange) => ({ ...exchange, ended: 'busy' }))
      }
      if (response.status === 429) {
        const { error } = refusalSchema.parse(await response.json())
        return change((exchange) => ({ ...exchange, ended: error }))
      }
      if (!response.ok || !response.body) throw new Error(`The engineer sent ${response.status}`)
      hasConversation.current = true
      for await (const line of linesOf(response.body)) {
        if (line) hear(eventSchema.parse(JSON.parse(line)))
      }
      // A stream that stops without an ending was cut off.
      change((exchange) =>
        exchange.answer || exchange.ended ? exchange : { ...exchange, ended: 'fault' },
      )
    } catch (error) {
      if (!stop.signal.aborted) console.error('The engineer could not be reached', error)
      change((exchange) => ({
        ...exchange,
        ended: exchange.ended ?? (stop.signal.aborted ? 'stopped' : 'offline'),
      }))
    }
  }

  return { exchanges, isBusy, ask, stop: () => work.current?.abort() }
}

async function* linesOf(body: ReadableStream<Uint8Array<ArrayBuffer>>): AsyncGenerator<string> {
  const reader = body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    const lines = (rest + value).split('\n')
    rest = lines.pop() ?? ''
    yield* lines
  }
  yield rest
}
