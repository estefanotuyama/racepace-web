import type { Evidence } from '@racepace/core/analysis'
import { gapText, paceText } from '../ui'

type Props = {
  evidence: Evidence
  nameOf: (driver: string) => string
  onShow: () => void
}

/** What a claim rests on, in one line, and a way to see it on the chart. */
export function EvidenceCard({ evidence, nameOf, onShow }: Props) {
  const { figure, line } = summary(evidence, nameOf)
  return (
    <div className="evidence">
      {figure && <b className="evidence-figure">{figure}</b>}
      <span className="quiet">{line}</span>
      <button type="button" className="evidence-show" onClick={onShow}>
        See it on the chart
      </button>
    </div>
  )
}

const RULES: Record<string, string> = { 'same-tyre': 'same tyre', 'clear-air': 'clear air' }

function summary(evidence: Evidence, nameOf: (driver: string) => string) {
  const { calculation, asked, lapsUsed, lapsLeftOut, outcome } = evidence
  const names = asked.names.map(nameOf)
  const pair = names.slice(0, 2).join(' and ')
  const rules = asked.rules.map((rule) => RULES[rule] ?? rule).join(', ')
  const laps = asked.laps ? `, laps ${asked.laps[0]} to ${asked.laps[1]}` : ''
  switch (calculation) {
    case 'pace': {
      const all = lapsUsed.length + lapsLeftOut.length
      const { by, faster, verdict } = outcome.values
      const counted = `${rules ? `, ${rules}` : ''}${laps}`
      if (!outcome.found || by?.is !== 'time') {
        return {
          figure: `${lapsUsed.length} of ${all} laps count`,
          line: `Too few to compare${counted}`,
        }
      }
      const isTooClose = verdict?.is === 'name' && verdict.name === 'too-close'
      const who = faster?.is === 'driver' && !isTooClose ? `${nameOf(faster.driver)} faster` : null
      return {
        figure: `${paceText(by.ms)} a lap`,
        line: `${who ?? 'Too close to call'}, median of ${lapsUsed.length} laps${counted}`,
      }
    }
    case 'gap': {
      const { gained, gainedBy } = outcome.values
      return outcome.found && gained?.is === 'time' && gainedBy?.is === 'driver'
        ? {
            figure: gapText(gained.ms),
            line: `gained by ${nameOf(gainedBy.driver)}${laps}, part by part`,
          }
        : { figure: null, line: `The gap between ${pair}` }
    }
    case 'laps': {
      const { by, faster } = outcome.values
      return by?.is === 'time' && faster?.is === 'driver-lap'
        ? {
            figure: `${(by.ms / 1000).toFixed(3)} s`,
            line: `${nameOf(faster.driver)}’s lap ${faster.lap} was faster`,
          }
        : { figure: null, line: 'Two laps, corner by corner' }
    }
    case 'long-runs':
      return { figure: null, line: 'The long runs, by typical lap' }
    case 'season':
      return { figure: null, line: `The championship of ${names.slice(1).join(' and ')}` }
    case 'moments':
      return { figure: null, line: `What happened${laps}` }
    case 'without-penalty':
      return { figure: null, line: `The result without ${pair}’s penalty` }
    default:
      return {
        figure: null,
        line: `The official result${names.length < 4 ? ` of ${names.join(', ').replace(/, ([^,]*)$/, ' and $1')}` : ''}`,
      }
  }
}
