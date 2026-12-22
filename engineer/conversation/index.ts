import { DurableObject } from 'cloudflare:workers'
import type { Question } from '@racepace/core/protocol'
import { answerQuestion } from '../agent'
import type { Env } from '../settings'
import { nameTrace, traceAnswer } from '../telemetry'

const DAY_MS = 24 * 60 * 60 * 1000

/** One visitor's conversation. It lives on the server and deletes itself a day after the last question. */
export class Conversation extends DurableObject<Env> {
  // Kept from the constructor so that reads and writes stay out of the trace.
  private readonly storage: DurableObjectStorage

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.storage = ctx.storage
  }

  override async fetch(request: Request): Promise<Response> {
    const question = await request.json<Question>()
    const turn = ((await this.storage.get<number>('turn')) ?? 0) + 1
    await this.storage.put('turn', turn)
    await this.storage.setAlarm(Date.now() + DAY_MS)
    nameTrace('question', { turn })
    return traceAnswer(() => answerQuestion({ question, turn, signal: request.signal }))
  }

  override async alarm(): Promise<void> {
    await this.storage.deleteAll()
  }
}
