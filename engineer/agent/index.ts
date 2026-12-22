import type { Question } from '@racepace/core/protocol'
import {
  createUIMessageStreamResponse,
  isStepCount,
  ToolLoopAgent,
  tool,
  toUIMessageStream,
} from 'ai'
import { z } from 'zod'
import { fakeModel } from './fakeModel'

export { askEngineer, type Reply } from './engineer'
export { type ModelName, openaiModel } from './model'

const MAX_STEPS = 8
const MAX_DURATION_MS = 60_000
const MAX_OUTPUT_TOKENS = 1_500

type Input = { question: Question; turn: number; signal: AbortSignal }

export async function answerQuestion({ question, turn, signal }: Input): Promise<Response> {
  const engineer = new ToolLoopAgent({
    model: fakeModel(),
    stopWhen: isStepCount(MAX_STEPS),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    telemetry: { functionId: 'engineer' },
    tools: {
      get_turn: tool({
        description: 'How many questions this conversation has had.',
        inputSchema: z.object({}),
        execute: async () => ({ turn }),
      }),
    },
  })
  const result = await engineer.stream({
    prompt: question.text,
    abortSignal: AbortSignal.any([signal, AbortSignal.timeout(MAX_DURATION_MS)]),
  })
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) })
}
