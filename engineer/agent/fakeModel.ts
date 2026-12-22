import { MockLanguageModelV4 } from 'ai/test'

const usage = {
  inputTokens: { total: 100, noCache: 100, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 20, text: 20, reasoning: 0 },
}

/** Stands in for the real model: asks for the facts about two drivers, then answers with them. */
export function fakeModel() {
  return new MockLanguageModelV4({
    modelId: 'fake',
    doGenerate: async ({ prompt }) => {
      const hasFacts = prompt.at(-1)?.role === 'tool'
      return hasFacts
        ? {
            content: [{ type: 'text', text: JSON.stringify(answer) }],
            finishReason: { unified: 'stop', raw: undefined },
            usage,
            warnings: [],
          }
        : {
            content: [
              {
                type: 'tool-call',
                toolCallId: 'facts',
                toolName: 'get_facts',
                input: JSON.stringify({ drivers: ['VER', 'PIA'] }),
              },
            ],
            finishReason: { unified: 'tool-calls', raw: undefined },
            usage,
            warnings: [],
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
