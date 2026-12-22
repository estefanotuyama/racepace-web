import type { Evidence } from '@racepace/core/analysis'
import type { Command } from '@racepace/core/view'
import { paceText } from '../ui'
import type { RaceView } from '../view'

const LEFT_OUT: Record<string, string> = {
  start: 'the start',
  'pit-lane': 'stops',
  'not-green': 'not under green',
  'red-flag': 'around a red flag',
  'different-tyre': 'on different tyres',
  traffic: 'in traffic',
  'no-lap': 'not driven by both',
  'no-time': 'without a time',
}

/** What the chosen laps say about pace, and the two rules that decide which laps count. */
export function PaceVerdict(props: {
  pace: Evidence
  view: RaceView
  nameOf: (driver: string) => string
  send: (command: Command) => void
}) {
  const { pace, view, nameOf, send } = props
  const { rules, laps } = view
  const { faster, by, verdict } = pace.outcome.values
  const conclusion = () => {
    if (!pace.outcome.found || by?.is !== 'time') return 'Not enough laps to compare.'
    return verdict?.is === 'name' && verdict.name === 'too-close'
      ? `Too close to call: ${paceText(by.ms)} a lap apart.`
      : `${faster?.is === 'driver' ? nameOf(faster.driver) : ''} ${paceText(by.ms)} a lap faster.`
  }
  const reasons = new Map<string, number>()
  for (const { reason } of pace.lapsLeftOut) reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
  const toggle = (rule: (typeof rules)[number]) =>
    send({
      do: 'choose-rules',
      rules: rules.includes(rule) ? rules.filter((other) => other !== rule) : [...rules, rule],
    })
  const leftOut = [...reasons].map(([reason, count]) => `${count} ${LEFT_OUT[reason] ?? reason}`)
  return (
    <div className="pace-verdict">
      <p title={leftOut.length ? `Left out: ${leftOut.join(', ')}` : undefined}>
        <b>{conclusion()}</b>{' '}
        <span className="quiet">
          {pace.lapsUsed.length} laps count
          {leftOut.length ? `. Left out: ${leftOut.join(', ')}` : ''}.
        </span>
      </p>
      <span className="rules">
        {laps && (
          <button
            type="button"
            className="button"
            aria-pressed="true"
            onClick={() => send({ do: 'choose-laps', laps: null })}
          >
            Laps {laps[0]} to {laps[1]}
          </button>
        )}
        <button
          type="button"
          className="button"
          aria-pressed={rules.includes('same-tyre')}
          onClick={() => toggle('same-tyre')}
        >
          Same tyre
        </button>
        <button
          type="button"
          className="button"
          aria-pressed={rules.includes('clear-air')}
          onClick={() => toggle('clear-air')}
        >
          Clear air
        </button>
      </span>
    </div>
  )
}
