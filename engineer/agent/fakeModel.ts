import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'

type ModelStream = Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream']
type Chunk = ModelStream extends ReadableStream<infer C> ? C : never

const ANSWER = 'This is a recorded answer. The real engineer arrives in step 5.'
const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 20, text: 20, reasoning: 0 },
}

/** Stands in for the real model: calls one tool, then speaks one word at a time. */
export function fakeModel() {
  return new MockLanguageModelV4({
    modelId: 'fake',
    doStream: async ({ prompt }) => {
      const toolHasRun = prompt.at(-1)?.role === 'tool'
      return {
        stream: simulateReadableStream<Chunk>({
          chunkDelayInMs: 60,
          chunks: toolHasRun
            ? [
                { type: 'text-start', id: 'answer' },
                ...ANSWER.split(/(?<= )/).map((delta) => ({
                  type: 'text-delta' as const,
                  id: 'answer',
                  delta,
                })),
                { type: 'text-end', id: 'answer' },
                { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
              ]
            : [
                { type: 'tool-call', toolCallId: 'turn', toolName: 'get_turn', input: '{}' },
                { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
              ],
        }),
      }
    },
  })
}
