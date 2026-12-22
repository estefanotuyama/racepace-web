import { simulateReadableStream } from 'ai'
import { MockLanguageModelV4 } from 'ai/test'

const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 20, text: 20, reasoning: 0 },
}

type Part =
  Awaited<ReturnType<MockLanguageModelV4['doStream']>>['stream'] extends ReadableStream<infer P>
    ? P
    : never

/** Stands in for the real model: asks for the facts about two drivers, then answers with them. */
export function fakeModel() {
  return new MockLanguageModelV4({
    modelId: 'fake',
    doStream: async ({ prompt }) => {
      const hasFacts = prompt.at(-1)?.role === 'tool'
      return {
        stream: simulateReadableStream<Part>({
          initialDelayInMs: null,
          chunkDelayInMs: null,
          chunks: hasFacts
            ? [
                { type: 'text-start', id: 'answer' },
                ...pieces.map((delta) => ({ type: 'text-delta' as const, id: 'answer', delta })),
                { type: 'text-end', id: 'answer' },
                { type: 'finish', finishReason: { unified: 'stop', raw: undefined }, usage },
              ]
            : [
                {
                  type: 'tool-call',
                  toolCallId: 'facts',
                  toolName: 'get_facts',
                  input: JSON.stringify({ drivers: ['VER', 'PIA'] }),
                },
                { type: 'finish', finishReason: { unified: 'tool-calls', raw: undefined }, usage },
              ],
        }),
      }
    },
  })
}

const answer = {
  claims: [
    {
      tag: 'measured',
      evidence: ['e1'],
      text: 'This is a recorded answer. {e1.winner} won by {e1.wonBy}.',
    },
  ],
}
/** A few letters at a time, the way a model writes. */
const pieces = JSON.stringify(answer).match(/.{1,4}/gs) ?? []
