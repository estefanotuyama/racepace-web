import { z } from 'zod'

export type Env = {
  CONVERSATIONS: DurableObjectNamespace
  /** The files the pipeline prepared. */
  FILES: R2Bucket
  LOGFIRE_TOKEN: string
  LOGFIRE_ENVIRONMENT: string
}

const settingsSchema = z.object({
  LOGFIRE_TOKEN: z.string().min(1),
  LOGFIRE_ENVIRONMENT: z.enum(['development', 'evals', 'live']),
})

/** Throws with the name of the missing setting, so a bad deploy fails on its first request. */
export function checkSettings(env: Env): void {
  settingsSchema.parse(env)
}
