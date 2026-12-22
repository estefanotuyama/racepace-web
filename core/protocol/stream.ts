import { z } from 'zod'
import type { Evidence } from '../analysis'
import { viewSchema } from '../view'
import { answerSchema } from './answer'

/** What the browser sends. The server keeps the conversation, so only the new question travels. */
export const questionSchema = z.strictObject({
  text: z.string().trim().min(1).max(500),
  /** What is on screen, so "here" and "they" mean something. */
  view: viewSchema,
  /** The page has no conversation yet, so whatever this browser asked before does not count. */
  startsOver: z.boolean(),
})
export type Question = z.infer<typeof questionSchema>

/** Questions in one conversation. */
export const MAX_QUESTIONS = 10

/** What the server sends while it answers, one JSON object a line, in the order it happens. Empty lines only keep the line open. */
export const eventSchema = z.discriminatedUnion('type', [
  /** The result of a calculation, before any words about it. */
  z.strictObject({
    type: z.literal('evidence'),
    ref: z.string(),
    // Our own server made it with the same code, so only its envelope is checked.
    evidence: z.custom<Evidence>((value) => typeof value === 'object' && value !== null),
  }),
  /** The engineer moved the screen. */
  z.strictObject({ type: z.literal('view'), view: viewSchema }),
  z.strictObject({ type: z.literal('answer'), answer: answerSchema }),
  /** There will be no answer. What was found so far stays. */
  z.strictObject({
    type: z.literal('ended'),
    because: z.enum(['too-long', 'too-many-questions', 'fault']),
  }),
])
export type EngineerEvent = z.infer<typeof eventSchema>

/** What the server says instead of an answer when a limit of the day is reached. */
export const refusalSchema = z.strictObject({
  error: z.enum(['visitor-limit', 'budget-used', 'crowded']),
})
