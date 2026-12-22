import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { askEngineer, openaiModel, type Reply } from '@racepace/engineer/agent'
import {
  budgetOf,
  isOverBudget,
  openMeter,
  pricedModel,
  type Spending,
} from '@racepace/engineer/meter'
import { Case, Dataset, Evaluator, type EvaluatorContext } from 'logfire/evals'
import { cases, type Case as Question } from './cases'
import { type ContestantName, contestants } from './contestants'
import { type Grade, grade, openJudge, written } from './graders'
import { namesAt, placeOf } from './places'
import { summarise } from './summary'

/**
 * Asks every question several times, grades the answers, and writes one file with all of it.
 *
 * npm run evals -- --who engineer --tries 5 --budget 0.30
 */
const { values: options } = parseArgs({
  options: {
    who: { type: 'string', default: 'engineer' },
    model: { type: 'string', default: 'gpt-6-luna' },
    tries: { type: 'string', default: '5' },
    /** Dollars, counted at full price. The run stops there. */
    budget: { type: 'string', default: '0.30' },
    /** A group or a question. Everything when left out. */
    only: { type: 'string' },
    /** What this run is for, in a few words. */
    note: { type: 'string', default: '' },
  },
})

/** One try at one question, as it is kept in the run file. */
export type Try = {
  claims: { tag: string; text: string; written: string; evidence: string[] }[]
  calls: { tool: string; input: unknown }[]
  grades: Grade[]
  /** Set when there was no answer at all. */
  error?: string
  spending: Spending
  seconds: number
}

const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error('Put OPENAI_API_KEY in evals/.env')
if (!(options.who in contestants)) throw new Error(`There is no ${options.who}`)
const who = options.who as ContestantName
const model = pricedModel(options.model)
const budget = budgetOf(options.budget)
const judgeMeter = openMeter('gpt-6-luna', budget)
const judge = openJudge(judgeMeter.metered(openaiModel('gpt-6-luna', apiKey)))

const asked = cases.filter(
  ({ id, group }) => !options.only || id === options.only || group === options.only,
)
if (asked.length === 0) throw new Error(`No question or group is called ${options.only}`)

class Grades extends Evaluator<Question, Try> {
  static evaluatorName = 'Grades'
  evaluate({ output }: EvaluatorContext<Question, Try>) {
    return Object.fromEntries(
      output.grades.map(({ name, pass, why }) => [name, why ? { value: pass, reason: why } : pass]),
    )
  }
}

const dataset = new Dataset<Question, Try>({
  name: 'race-engineer',
  cases: asked.map((question) => new Case({ name: question.id, inputs: question })),
  evaluators: [new Grades()],
})
const report = await dataset.evaluate(answerOnce, {
  name: `${who} on ${model}`,
  repeat: Number(options.tries),
  maxConcurrency: 8,
  metadata: { who, model, note: options.note },
})

const at = new Date()
const run = {
  at: at.toISOString(),
  commit: execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim(),
  who,
  model,
  note: options.note,
  tries: Number(options.tries),
  /** Why it ended early. The answers up to then are kept, because they were paid for. */
  stopped: report.failures[0]?.error_message ?? null,
  judge: judgeMeter.total,
  questions: asked.map((question) => ({
    id: question.id,
    group: question.group,
    turns: question.turns,
    tries: report.cases
      .filter((result) => result.inputs.id === question.id)
      .map((result) => result.output),
  })),
}
export type Run = typeof run

const folder = new URL('./runs/', import.meta.url)
mkdirSync(folder, { recursive: true })
const name = `${at.toISOString().slice(0, 19).replaceAll(':', '')}-${who}-${model}.json`
writeFileSync(new URL(name, folder), `${JSON.stringify(run, null, 1)}\n`)
console.log(summarise(run))
console.log(`\nevals/runs/${name}`)
if (run.stopped) throw new Error(`The run is not complete: ${run.stopped}`)

async function answerOnce(question: Question): Promise<Try> {
  const meter = openMeter(model, budget)
  const started = performance.now()
  const names = namesAt(question.place)
  const { data, view } = placeOf(question.place)
  const seconds = () => Math.round((performance.now() - started) / 100) / 10
  try {
    type Before = Pick<Parameters<typeof askEngineer>[0], 'history' | 'earlier' | 'view'>
    let state: Before = { history: [], earlier: new Map(), view }
    let reply: Reply | null = null
    for (const turn of question.turns) {
      reply = await askEngineer({
        ...contestants[who],
        model: meter.metered(openaiModel(model, apiKey ?? '')),
        data,
        ...state,
        question: turn,
      })
      state = { history: reply.history, earlier: reply.desk.evidence, view: reply.desk.view }
    }
    if (!reply) throw new Error(`${question.id} has no turns`)
    const sentences = written(reply, names)
    return {
      claims: reply.answer.claims.map((claim, i) => ({ ...claim, written: sentences[i] ?? '' })),
      calls: reply.calls,
      grades: await gradesOf(question, reply, names),
      spending: meter.total,
      seconds: seconds(),
    }
  } catch (error) {
    // Out of money says nothing about the answer, so the whole run stops.
    if (isOverBudget(error)) throw error
    const why = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
    return {
      claims: [],
      calls: [],
      grades: [{ name: 'answers at all', pass: false, why }],
      error: why,
      spending: meter.total,
      seconds: seconds(),
    }
  }
}

/** The answer was paid for, so it is kept when the judge fails. */
async function gradesOf(
  question: Question,
  reply: Reply,
  names: (code: string) => string,
): Promise<Grade[]> {
  try {
    return await grade(question, reply, names, judge)
  } catch (error) {
    if (isOverBudget(error)) throw error
    return [{ name: 'the judge answered', pass: false, why: `${error}` }]
  }
}
