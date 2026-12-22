import { readFileSync } from 'node:fs'
import type { RaceSession } from '@racepace/core/session'
import { type Data, type Desk, toolsFor } from '@racepace/engineer/tools'
import { type ToolSet, tool } from 'ai'
import { z } from 'zod'

const prompt = readFileSync(new URL('../engineer/agent/prompt.md', import.meta.url), 'utf8')

type Contestant = {
  instructions: string
  tools?: (data: Data, desk: Desk) => ToolSet
}

/** Who can answer the questions: the real engineer, and two baselines to compare it with. */
export const contestants = {
  engineer: { instructions: prompt },

  /** Shows what the tools add. */
  'no-tools': {
    instructions: `You are a Formula 1 race engineer answering a visitor's question about the session below. You have no data tools, so answer from what you know. Give one to four short claims. Tag each one: measured for facts you are sure of, inferred for what follows from them, cant-tell for what you cannot know. Leave the evidence list empty.`,
    tools: () => ({}),
  },

  /** Shows what a fair comparison adds: the same tools, but pace is an average of all laps. */
  'plain-average': {
    instructions: prompt,
    tools: (data, desk) => {
      const tools = toolsFor(data, desk)
      const { session } = data
      if (session?.kind !== 'race' && session?.kind !== 'sprint') return tools
      return { ...tools, compare_pace: plainAverage(session, desk) }
    },
  },
} satisfies Record<string, Contestant>

export type ContestantName = keyof typeof contestants

function plainAverage(session: RaceSession, desk: Desk) {
  const driver = z.enum(session.entries.map((entry) => entry.driver))
  const lap = z.int().min(1).max(session.lapsPlanned).nullable()
  return tool({
    description: 'Who was faster: the average lap time of two drivers over a range of laps.',
    inputSchema: z.strictObject({ first: driver, second: driver, fromLap: lap, toLap: lap }),
    execute: async ({ first, second, fromLap, toLap }) => {
      const [from, to] = [fromLap ?? 1, toLap ?? session.lapsPlanned]
      const average = (who: string) => {
        const times = session.laps
          .filter((row) => row.driver === who && row.lap >= from && row.lap <= to)
          .flatMap((row) => row.timeMs ?? [])
        return times.reduce((sum, ms) => sum + ms, 0) / times.length
      }
      const difference = Math.round(average(first) - average(second))
      return desk.keep({
        id: `average:${first}-${second}:${from}-${to}`,
        calculation: 'average',
        asked: { names: [first, second], laps: [from, to], rules: [] },
        lapsUsed: [],
        lapsLeftOut: [],
        view: desk.view,
        outcome: {
          found: true,
          values: {
            faster: { is: 'driver', driver: difference < 0 ? first : second },
            by: { is: 'time', ms: Math.abs(difference) },
          },
          tables: {},
        },
      })
    },
  })
}
