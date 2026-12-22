import { fillIn } from '@racepace/core/protocol'
import { askEngineer, openaiModel } from '@racepace/engineer/agent'
import { openMeter } from '@racepace/engineer/meter'
import type { Place } from './cases'
import { contestants } from './contestants'
import { namesAt, placeOf } from './places'

/** One question: npm run ask -- "Was Max just faster than Piastri?" abu-dhabi-race */
const question = process.argv[2]
const apiKey = process.env.OPENAI_API_KEY
if (!question || !apiKey) throw new Error('Give a question, and OPENAI_API_KEY in evals/.env')

const place = (process.argv[3] ?? 'abu-dhabi-race') as Place
const meter = openMeter('gpt-6-luna', { leftUsd: 0.02 })
const started = performance.now()
const reply = await askEngineer({
  ...contestants.engineer,
  ...placeOf(place),
  model: meter.metered(openaiModel('gpt-6-luna', apiKey)),
  history: [],
  earlier: new Map(),
  question,
})
for (const { tool, input } of reply.calls) console.log(tool, JSON.stringify(input))
for (const { tag, text, evidence } of reply.answer.claims) {
  const filled = fillIn(text, reply.desk.evidence, namesAt(place))
  console.log(`\n[${tag}] ${filled.text}\n  ${text} ${evidence.join(' ')}`)
}
console.log(meter.total, `${((performance.now() - started) / 1000).toFixed(1)} s`)
