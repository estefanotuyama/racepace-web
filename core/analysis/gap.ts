import { hasPitTime, type InRedFlag, redFlagsIn } from '../rules'
import type { Lap, RaceSession } from '../session'
import type { LapRange } from '../view'
import { driver, type Evidence, evidence, favours, lap as lapValue, name, time } from './evidence'
import { expectAskable, lapNumbers, lapsOf, leadMs, raceView, sharedLaps } from './laps'

type Phase = 'red-flag' | 'start' | 'pit-lane' | 'safety-car' | 'virtual-safety-car' | 'racing'

/** Splits the change in a gap into phases that add up exactly. */
export function explainGap(
  session: RaceSession,
  a: string,
  b: string,
  asked: LapRange | null,
): Evidence {
  expectAskable(session, [a, b], asked)
  const common = {
    calculation: 'gap',
    names: [a, b],
    laps: asked,
    view: raceView(session, [a, b], { laps: asked }),
  }
  const laps = lapsOf(session)
  const shared = sharedLaps(laps, a, b)
  if (!shared) {
    return evidence({ ...common, outcome: { found: false, reason: 'no-shared-laps', values: {} } })
  }
  const range = asked ?? shared
  const [from, to] = range
  if (to > shared[1]) {
    const values = { lap: lapValue(shared[1]) }
    return evidence({ ...common, outcome: { found: false, reason: 'lap-not-reached', values } })
  }
  const leads = new Map<number, number>()
  for (const lap of [from - 1, ...lapNumbers(range)]) {
    const lead = leadMs(laps, a, b, lap)
    if (lead === null) {
      const values = { lap: lapValue(lap) }
      return evidence({ ...common, outcome: { found: false, reason: 'no-clock', values } })
    }
    leads.set(lap, lead)
  }
  const leadAt = (lap: number) => {
    const lead = leads.get(lap)
    if (lead === undefined) throw new Error(`Lap ${lap} is outside ${from} to ${to}`)
    return lead
  }
  const change = (first: number, last: number) => leadAt(last) - leadAt(first - 1)

  const inRedFlag = redFlagsIn(session)
  const phases: { phase: Phase; from: number; to: number }[] = []
  for (const lap of lapNumbers(range)) {
    const phase = phaseOf(laps(a).get(lap), laps(b).get(lap), lap, inRedFlag)
    const open = phases.at(-1)
    if (open?.phase === phase) open.to = lap
    else phases.push({ phase, from: lap, to: lap })
  }
  const inPits = (who: string, first: number, last: number) =>
    lapNumbers([first, last]).some((lap) => {
      const row = laps(who).get(lap)
      return row !== undefined && hasPitTime(row)
    })

  const end = favours(leadAt(to), driver(a), driver(b))
  const total = favours(change(from, to), driver(a), driver(b))
  return evidence({
    ...common,
    lapsUsed: lapNumbers(range),
    outcome: {
      found: true,
      values: {
        ahead: end.who,
        lead: time(end.by),
        gainedBy: total.who,
        gained: time(total.by),
        from: lapValue(from),
        to: lapValue(to),
      },
      tables: {
        phases: phases.map(({ phase, from: first, to: last }) => {
          const gain = favours(change(first, last), driver(a), driver(b))
          const stopped = [a, b].filter((who) => inPits(who, first, last))
          const [one] = stopped
          return {
            phase: name(phase),
            from: lapValue(first),
            to: lapValue(last),
            gainedBy: gain.who,
            gained: time(gain.by),
            inPits:
              phase !== 'pit-lane' || !one ? null : stopped.length > 1 ? name('both') : driver(one),
          }
        }),
      },
    },
  })
}

function phaseOf(a: Lap | undefined, b: Lap | undefined, lap: number, inRedFlag: InRedFlag): Phase {
  const both = [a, b].filter((row) => row !== undefined)
  const during = (state: string) => both.some((row) => row.track?.some((s) => s === state))
  const allGreen = both.every((row) => row.track?.every((state) => state === 'green'))
  if (both.some(inRedFlag)) return 'red-flag'
  if (lap === 1 || (lap === 2 && !allGreen)) return 'start'
  if (both.some(hasPitTime)) return 'pit-lane'
  if (during('safety-car')) return 'safety-car'
  if (during('virtual-safety-car')) return 'virtual-safety-car'
  return 'racing'
}
