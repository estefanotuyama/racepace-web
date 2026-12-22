import { DurableObject } from 'cloudflare:workers'
import type { Evidence } from '@racepace/core/analysis'
import { type EngineerEvent, MAX_QUESTIONS, type Question } from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import type { ModelMessage } from 'ai'
import { askEngineer, fakeModel, openaiModel } from '../agent'
// biome-ignore lint/style/noRestrictedImports: only the server's bundler can read this file, so the index, which the evals use too, cannot pass it on.
import instructions from '../agent/prompt.md'
import { loadData } from '../data'
import { isOverBudget, limitsOf, openMeter, QUESTION_USD } from '../limits'
import type { Env } from '../settings'
import { nameTrace, traceAnswer } from '../telemetry'

const DAY_MS = 24 * 60 * 60 * 1000
const PULSE_MS = 500
const MODEL = 'gpt-6-luna'

/** A question the limits let through, and the room they keep for it. */
type Admitted = { question: Question; reservation: string }

/** What was said and found so far, about one session. */
type Memory = {
  about: string
  history: ModelMessage[]
  evidence: [string, Evidence][]
}

/** One visitor's conversation. It lives on the server and deletes itself a day after the last question. */
export class Conversation extends DurableObject<Env> {
  // Kept from the constructor so that reads and writes stay out of the trace.
  private readonly storage: DurableObjectStorage
  private readonly settings: Env
  private isAnswering = false

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.storage = ctx.storage
    this.settings = env
  }

  override async fetch(request: Request): Promise<Response> {
    const { question, reservation } = await request.json<Admitted>()
    if (this.isAnswering) {
      await limitsOf(this.settings).settle(reservation, 0)
      return Response.json({ error: 'one_at_a_time' }, { status: 409 })
    }
    this.isAnswering = true
    const meter = openMeter(MODEL, { leftUsd: QUESTION_USD })
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>()
    const writer = writable.getWriter()
    const encoder = new TextEncoder()
    // A write is the only way to notice that the visitor left. Then the model stops, so we stop
    // paying for it.
    const visitor = new AbortController()
    const pulse = setInterval(() => {
      writer.write(encoder.encode('\n')).catch(() => visitor.abort())
    }, PULSE_MS)
    const send = (event: EngineerEvent) =>
      // When the visitor has left, there is nobody to tell.
      writer.write(encoder.encode(`${JSON.stringify(event)}\n`)).catch(() => {})
    this.ctx.waitUntil(
      this.answer(question, visitor.signal, meter, send)
        .catch(async (error: unknown) => {
          console.error('The engineer could not answer', error)
          await send({ type: 'ended', because: isTooLong(error) ? 'too-long' : 'fault' })
        })
        .finally(async () => {
          clearInterval(pulse)
          this.isAnswering = false
          await writer.close().catch(() => {})
          await limitsOf(this.settings).settle(reservation, meter.total.usd)
        }),
    )
    return new Response(readable, { headers: { 'content-type': 'application/x-ndjson' } })
  }

  private async answer(
    { text, view }: Question,
    signal: AbortSignal,
    meter: ReturnType<typeof openMeter>,
    send: (event: EngineerEvent) => Promise<void>,
  ): Promise<void> {
    const asked = (await this.storage.get<number>('asked')) ?? 0
    if (asked >= MAX_QUESTIONS) return send({ type: 'ended', because: 'too-many-questions' })
    // Counted before the answer, so leaving early does not make a question free.
    await this.storage.put('asked', asked + 1)
    await this.storage.setAlarm(Date.now() + DAY_MS)
    const memory = await this.recall(view)
    const data = await loadData(view, this.settings)
    if (!data) throw new Error(`There are no files for ${memory.about}`)
    nameTrace('question', { turn: asked + 1, about: memory.about })
    const reply = await traceAnswer(() =>
      askEngineer({
        model: meter.metered(this.model()),
        instructions,
        data,
        view,
        history: memory.history,
        earlier: new Map(memory.evidence),
        question: text,
        signal,
        tell: (event) => void send(event),
      }),
    )
    await send({ type: 'answer', answer: reply.answer })
    await this.storage.put<Memory>('memory', {
      about: memory.about,
      history: reply.history,
      evidence: [...reply.desk.evidence],
    })
  }

  /** A question about another session starts afresh, because e1 there is something else here. */
  private async recall(view: View): Promise<Memory> {
    const about = view.page === 'season' ? `${view.year}` : placeOf(view)
    const memory = await this.storage.get<Memory>('memory')
    return memory?.about === about ? memory : { about, history: [], evidence: [] }
  }

  private model() {
    const { ENGINEER, OPENAI_API_KEY } = this.settings
    return ENGINEER === 'fake' ? fakeModel() : openaiModel(MODEL, OPENAI_API_KEY)
  }

  override async alarm(): Promise<void> {
    await this.storage.deleteAll()
  }
}

const placeOf = ({ year, weekend, session }: Exclude<View, { page: 'season' }>) =>
  `${year}/${weekend}/${session}`

/** Out of time, or out of what one question may cost. */
const isTooLong = (error: unknown) =>
  isOverBudget(error) || (error instanceof Error && error.name === 'TimeoutError')
