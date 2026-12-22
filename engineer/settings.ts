import { z } from 'zod'
import type { Limits } from './limits'

export type Env = {
  CONVERSATIONS: DurableObjectNamespace
  LIMITS: DurableObjectNamespace<Limits>
  /** The files the pipeline prepared. */
  FILES: R2Bucket
  LOGFIRE_TOKEN: string
  LOGFIRE_ENVIRONMENT: string
  /** `fake` gives a recorded answer and costs nothing. */
  ENGINEER: 'live' | 'fake'
  OPENAI_API_KEY: string
}

const settingsSchema = z
  .object({
    LOGFIRE_TOKEN: z.string().min(1),
    LOGFIRE_ENVIRONMENT: z.enum(['development', 'evals', 'live']),
    ENGINEER: z.enum(['live', 'fake']),
    OPENAI_API_KEY: z.string().min(1).optional(),
  })
  .refine((settings) => settings.ENGINEER === 'fake' || settings.OPENAI_API_KEY, {
    message: 'The live engineer needs a key',
    path: ['OPENAI_API_KEY'],
  })

/** Throws with the name of the missing setting, so a bad deploy fails on its first request. */
export function checkSettings(env: Env): void {
  settingsSchema.parse(env)
}
