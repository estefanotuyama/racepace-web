import { z } from 'zod'

export {
  type Answer,
  answerSchema,
  type Claim,
  type EvidenceByRef,
  fillIn,
  rowNames,
  write,
} from './answer'

/** What the browser sends. The server keeps the conversation, so only the new question travels. */
export const questionSchema = z.strictObject({
  text: z.string().trim().min(1).max(500),
})
export type Question = z.infer<typeof questionSchema>

/** The engineer's tools as the page sees them: what went in and what came out. */
export type EngineerTools = {
  get_turn: { input: Record<string, never>; output: { turn: number } }
}
