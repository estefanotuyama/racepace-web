import {
  type Answer,
  answerSchema,
  type EngineerEvent,
  type EvidenceByRef,
} from '@racepace/core/protocol'
import type { View } from '@racepace/core/view'
import {
  isStepCount,
  type LanguageModel,
  type LanguageModelUsage,
  type ModelMessage,
  Output,
  ToolLoopAgent,
  type ToolSet,
} from 'ai'
import { type Data, type Desk, MAX_CALCULATIONS, openDesk, toolsFor } from '../tools'
import { brief } from './brief'

const MAX_STEPS = 8
const MAX_DURATION_MS = 60_000
const MAX_OUTPUT_TOKENS = 3_000

type Input = {
  model: LanguageModel
  instructions: string
  data: Data
  view: View
  /** What was said before, as an earlier result returned it. */
  history: readonly ModelMessage[]
  /** The evidence behind it, which the history refers to. */
  earlier: EvidenceByRef
  question: string
  /** Stops the work when the visitor leaves. */
  signal?: AbortSignal
  tell?: (event: EngineerEvent) => void
  /** Evals swap a tool here to see what it is worth. */
  tools?: (data: Data, desk: Desk) => ToolSet
}

export type Reply = {
  answer: Answer
  desk: Desk
  history: ModelMessage[]
  calls: { tool: string; input: unknown }[]
  usage: LanguageModelUsage
}

/** One question, from the first look at the data to a finished answer. */
export async function askEngineer(input: Input): Promise<Reply> {
  const { model, instructions, data, view, history, earlier, question, tools = toolsFor } = input
  const desk = openDesk(view, earlier, input.tell)
  const agent = new ToolLoopAgent({
    model,
    instructions: `${instructions}\n\n${brief(data)}`,
    tools: tools(data, desk),
    output: Output.object({ schema: answerSchema }),
    stopWhen: isStepCount(MAX_STEPS),
    prepareStep: ({ steps }) => {
      const calls = steps.flatMap((step) => step.toolCalls).length
      const mustAnswer = calls >= MAX_CALCULATIONS || steps.length === MAX_STEPS - 1
      return mustAnswer ? { toolChoice: 'none' } : {}
    },
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    telemetry: { functionId: 'engineer' },
  })
  const asked: ModelMessage = {
    role: 'user',
    content: [
      { type: 'text', text: `On screen: ${JSON.stringify(view)}` },
      { type: 'text', text: question },
    ],
  }
  const messages = [...history, asked]
  const result = await agent.generate({
    messages,
    abortSignal: AbortSignal.any([
      AbortSignal.timeout(MAX_DURATION_MS),
      ...(input.signal ? [input.signal] : []),
    ]),
  })
  return {
    answer: result.output,
    desk,
    history: [...messages, ...result.response.messages],
    calls: result.steps.flatMap((step) =>
      step.toolCalls.map(({ toolName, input }) => ({ tool: toolName, input })),
    ),
    usage: result.totalUsage,
  }
}
