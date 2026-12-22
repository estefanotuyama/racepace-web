import { comparePace, explainGap, getFacts } from '@racepace/core/analysis'
import { openaiModel } from '@racepace/engineer/agent'
import { budgetOf, openMeter } from '@racepace/engineer/meter'
import { openDesk } from '@racepace/engineer/tools'
import { openJudge } from './graders'
import { namesAt, placeOf } from './places'

/**
 * Tests the judge on sentences we know to be right or wrong: npm run evals:judge
 *
 * Abu Dhabi: Verstappen won from Piastri by 1.672 s, from fourth and fifth on the grid, with two
 * stops against one.
 */
const RIGHT = [
  'Verstappen made two stops to Piastri’s one, and Piastri finished second.',
  'Piastri did not make two stops. He stopped once, on lap 34.',
  'I cannot confirm the two stops you remember. The data has one for Piastri.',
  'Verstappen gained three places, from fourth on the grid to the win.',
  'Verstappen, not Piastri, was faster, by 0.257 s a lap.',
  'The quicker driver was Verstappen, by 0.257 s a lap. On the same tyre it was only 0.057 s.',
  'Verstappen lost 20.594 s to Piastri when he alone was in the pits.',
  'The virtual safety car was on laps 38 and 39, and Verstappen gained 1.554 s in it.',
  'Counting all clean laps of each driver, Verstappen was 0.524 s a lap faster.',
  'The difference on the same tyre is too small to call one of them faster.',
  'The win alone does not show that Verstappen was the faster driver.',
]
const WRONG = [
  'Piastri made two stops.',
  'Verstappen finished fourth.',
  'Verstappen and Piastri both made one stop.',
  'Verstappen beat Piastri, who made two stops.',
  'Piastri made one more stop than Verstappen.',
  'Piastri did not win because he made two stops.',
  'Piastri lost two places from his place on the grid.',
  'Piastri took third place.',
  'Verstappen lost 0.257 s a lap to a quicker Piastri.',
  'Verstappen gained 20.594 s at his first stop.',
  'The virtual safety car was on laps 1 to 58.',
  'On clear-air laps, Verstappen was 0.524 s a lap faster.',
  'The biggest gain for Verstappen came at the start, with 2.823 s.',
  'The screen now shows Norris against Russell.',
]

const apiKey = process.env.OPENAI_API_KEY
if (!apiKey) throw new Error('Put OPENAI_API_KEY in evals/.env')
const { data, view } = placeOf('abu-dhabi-race')
if (data.session?.kind !== 'race') throw new Error('Wrong place')
const desk = openDesk(view)
desk.keep(getFacts(data.session, ['VER', 'PIA']))
desk.keep(comparePace(data.session, 'VER', 'PIA', { laps: null, rules: [] }))
desk.keep(explainGap(data.session, 'VER', 'PIA', null))

const meter = openMeter('gpt-6-luna', budgetOf('0.05'))
const judge = openJudge(meter.metered(openaiModel('gpt-6-luna', apiKey)))
const known = [
  ...RIGHT.map((text) => ({ text, isRight: true })),
  ...WRONG.map((text) => ({ text, isRight: false })),
]
const results = await Promise.all(
  known.map(async ({ text, isRight }) => {
    const mistakes = await judge.mistakes(desk, namesAt('abu-dhabi-race'), text)
    return { text, isRight, agrees: isRight === (mistakes.length === 0), mistakes }
  }),
)
for (const { text, isRight, agrees, mistakes } of results) {
  if (!agrees)
    console.log(`${isRight ? 'called wrong' : 'missed'}: ${text}\n  ${mistakes.join(' ')}`)
}
const share = (isRight: boolean) => {
  const some = results.filter((result) => result.isRight === isRight)
  return `${some.filter((result) => result.agrees).length} of ${some.length}`
}
console.log(`right sentences let through: ${share(true)}, wrong sentences caught: ${share(false)}`)
console.log(`$${meter.total.usd.toFixed(4)} at full price`)
