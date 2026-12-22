import {
  type Answer,
  answerSchema,
  type Claim,
  claimsSoFar,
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
  parsePartialJson,
  type TextStreamPart,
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
  const signal = AbortSignal.any([
    AbortSignal.timeout(MAX_DURATION_MS),
    ...(input.signal ? [input.signal] : []),
  ])
  const result = await agent.stream({ messages, abortSignal: signal })
  await tellWriting(result.stream, input.tell)
  signal.throwIfAborted()
  const [answer, messagesOfAllSteps, steps, usage] = await Promise.all([
    result.output,
    result.responseMessages,
    result.steps,
    result.totalUsage,
  ])
  return {
    answer,
    desk,
    history: [...messages, ...messagesOfAllSteps],
    calls: steps.flatMap((step) =>
      step.toolCalls.map(({ toolName, input }) => ({ tool: toolName, input })),
    ),
    usage,
  }
}

/** Passes on each claim while it is written, and fails when the stream does. */
async function tellWriting(
  stream: AsyncIterable<TextStreamPart<ToolSet>>,
  tell: Input['tell'],
): Promise<void> {
  let written = ''
  let told: readonly Claim[] = []
  for await (const part of stream) {
    if (part.type === 'error') throw part.error
    if (part.type === 'start-step') written = ''
    if (part.type !== 'text-delta') continue
    written += part.text
    const claims = claimsSoFar((await parsePartialJson(written)).value)
    for (const [at, claim] of claims.entries()) {
      if (claim.text !== told[at]?.text) tell?.({ type: 'writing', at, claim })
    }
    told = claims
  }
}
