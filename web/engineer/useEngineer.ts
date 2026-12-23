import {
  type Claim,
  type EngineerEvent,
  type EvidenceByRef,
  eventSchema,
  refusalSchema,
} from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import { useEffect, useRef, useState } from 'react'

/** Why there is no answer, or only the beginning of one. */
export type Ending =
  | Extract<EngineerEvent, { type: 'ended' }>['because']
  | 'stopped'
  | 'busy'
  | 'visitor-limit'
  | 'budget-used'
  | 'crowded'
  | 'offline'
  /** A limit of the day was met, and that day is over. */
  | 'open-again'

/** Looks again and again whether a limit is over, because one long wait stops while a laptop sleeps. */
const LOOKS_EVERY_MS = 10_000

/** The server takes up to this long to notice that somebody stopped, and until then it is busy. */
const NOTICES_AFTER_MS = 1_600

export type Exchange = {
  id: number
  question: string
  /** What the engineer looked up for this question, in its own words, newest last. */
  steps: readonly string[]
  /** Everything found so far in the conversation, by its short name. */
  evidence: EvidenceByRef
  /** The answer, or as much of it as is written. */
  claims: readonly Claim[]
  state: 'working' | 'answered' | Ending
  /** Set when a limit of the day was met: when questions are taken again. */
  againAt: Date | null
}

/** Asks the engineer, and hands on every view it wants to show while it works. */
export function useEngineer(onView: (view: View) => void) {
  const [exchanges, setExchanges] = useState<readonly Exchange[]>([])
  const work = useRef<AbortController | null>(null)
  // Only an accepted question starts a conversation on the server.
  const hasConversation = useRef(false)
  const lastId = useRef(0)
  const stoppedAt = useRef(Number.NEGATIVE_INFINITY)
  useEffect(() => () => work.current?.abort(), [])
  const last = exchanges.at(-1)
  const againAt = last?.againAt
  useEffect(() => {
    if (!againAt) return
    const looking = setInterval(() => {
      if (Date.now() < againAt.getTime()) return
      setExchanges((all) =>
        all.map((one) => (one.againAt ? { ...one, againAt: null, state: 'open-again' } : one)),
      )
    }, LOOKS_EVERY_MS)
    return () => clearInterval(looking)
  }, [againAt])

  async function ask(question: string, view: View, before = exchanges) {
    const id = ++lastId.current
    const evidence = before.at(-1)?.evidence ?? new Map()
    setExchanges([
      ...before,
      { id, question, steps: [], evidence, claims: [], state: 'working', againAt: null },
    ])
    const change = (update: (exchange: Exchange) => Partial<Exchange>) =>
      setExchanges((all) => all.map((one) => (one.id === id ? { ...one, ...update(one) } : one)))
    const end = (state: Ending) => change((one) => (one.state === 'working' ? { state } : {}))

    function hear(event: EngineerEvent) {
      switch (event.type) {
        case 'step':
          return change(({ steps }) => ({ steps: [...steps, event.text] }))
        case 'evidence':
          onView(event.evidence.view)
          return change(({ evidence }) => ({
            evidence: new Map(evidence).set(event.ref, event.evidence),
          }))
        case 'view':
          return onView(event.view)
        case 'writing':
          return change(({ claims }) => ({ claims: claims.toSpliced(event.at, 1, event.claim) }))
        case 'answer':
          return change(() => ({ claims: event.answer.claims, state: 'answered' }))
        case 'ended':
          return end(event.because)
      }
    }

    const stop = new AbortController()
    work.current = stop
    try {
      const waitMs = stoppedAt.current + NOTICES_AFTER_MS - performance.now()
      if (waitMs > 0 && hasConversation.current) {
        await waitFor(waitMs, stop.signal)
      }
      const response = await fetch('/api/questions', {
        method: 'POST',
        body: JSON.stringify({ text: question, view, startsOver: !hasConversation.current }),
        signal: stop.signal,
      })
      if (response.status === 409) return end('busy')
      if (response.status === 429) {
        const refusal = refusalSchema.parse(await response.json())
        if (refusal.error !== 'crowded') change(() => ({ againAt: new Date(refusal.againAt) }))
        return end(refusal.error)
      }
      if (!response.ok || !response.body) throw new Error(`The engineer sent ${response.status}`)
      hasConversation.current = true
      for await (const line of linesOf(response.body)) {
        if (line) hear(eventSchema.parse(JSON.parse(line)))
      }
      // A stream that stops without an ending was cut off.
      end('fault')
    } catch (error) {
      if (stop.signal.aborted) return end('stopped')
      console.error('The engineer could not answer', error)
      // Browsers report a broken connection as a TypeError. Anything else is ours.
      end(error instanceof TypeError ? 'offline' : 'fault')
    }
  }

  return {
    exchanges,
    isBusy: last?.state === 'working',
    ask: (question: string, view: View) => void ask(question, view),
    /** Asks the last question again, in place of the try that failed. */
    askAgain: (view: View) => {
      if (last) void ask(last.question, view, exchanges.slice(0, -1))
    },
    stop: () => {
      stoppedAt.current = performance.now()
      work.current?.abort()
    },
    /** Forgets the conversation here. The next question starts a new one on the server. */
    startOver: () => {
      work.current?.abort()
      hasConversation.current = false
      setExchanges([])
    },
  }
}

/** Waits, or fails at once when it is stopped. */
const waitFor = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    const timer = setTimeout(done, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      fail(signal.reason)
    })
  })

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
