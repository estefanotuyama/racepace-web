import { hasPitTime, isNeutralised, redFlagsIn } from '../rules'
import type { Lap, RaceSession } from '../session'
import type { LapRange } from '../view'
import {
  driver as driverValue,
  type Evidence,
  evidence,
  lap as lapValue,
  name,
  orNull,
  type Row,
} from './evidence'
import { stopLaps } from './facts'
import { expectAskable, type LapsOf, lapsOf, raceView } from './laps'

/** In the order they are listed within a lap. */
const KINDS = ['pass', 'pass-at-restart', 'stop', 'retired', 'flag', 'notice'] as const

type Moment = {
  what: (typeof KINDS)[number]
  lap: number
  driver: string | null
  other: string | null
  text: string
  /** Everyone it involves. Null when it involves the whole race. */
  involves: readonly string[] | null
}

/** Passes, stops, retirements, flags and race control notices in a range of laps. */
export function findMoments(
  session: RaceSession,
  range: LapRange,
  /** Null for everyone. */
  drivers: readonly [string, ...string[]] | null,
): Evidence {
  expectAskable(session, drivers ?? [], range)
  const laps = lapsOf(session)
  const [from, to] = range
  const found = [
    ...passes(session, laps),
    ...stops(session, laps),
    ...retirements(session, laps),
    ...flags(session),
    ...notices(session),
  ]
    .filter((m) => m.lap >= from && m.lap <= to)
    .filter((m) => !drivers || !m.involves || m.involves.some((who) => drivers.includes(who)))
    .sort(inOrder)
  return evidence({
    calculation: 'moments',
    names: drivers ?? [],
    laps: range,
    view: raceView(session, drivers ?? [], { laps: range, tab: 'order' }),
    outcome: { found: true, values: {}, tables: { moments: found.map(toRow) } },
  })
}

function passes(session: RaceSession, laps: LapsOf): Moment[] {
  const found: Moment[] = []
  const inRedFlag = redFlagsIn(session)
  const drivers = session.entries.map((entry) => entry.driver)
  for (const driver of drivers) {
    for (const other of drivers) {
      for (const [number, now] of laps(driver)) {
        const rows = [
          now,
          laps(driver).get(number - 1),
          laps(other).get(number),
          laps(other).get(number - 1),
        ]
        const [mine, mineBefore, theirs, theirsBefore] = rows
        if (!mine || !mineBefore || !theirs || !theirsBefore) continue
        if (!isAhead(mine, theirs) || !isAhead(theirsBefore, mineBefore)) continue
        if (hasPitTime(mine) || hasPitTime(theirs)) continue
        // A car that left the pits a lap earlier was already racing again. One that entered was not.
        if (mineBefore.pitInMs !== null || theirsBefore.pitInMs !== null) continue
        if (isNeutralised(mine) || isNeutralised(theirs)) continue
        found.push({
          what: inRedFlag(mine) || inRedFlag(theirs) ? 'pass-at-restart' : 'pass',
          lap: number,
          driver,
          other,
          text: '',
          involves: [driver, other],
        })
      }
    }
  }
  return found
}

function isAhead(x: Lap, y: Lap): boolean {
  return x.position !== null && y.position !== null && x.position < y.position
}

function stops(session: RaceSession, laps: LapsOf): Moment[] {
  return session.entries.flatMap(({ driver }) =>
    stopLaps(laps, driver).map((lap) => ({
      what: 'stop' as const,
      lap,
      driver,
      other: null,
      text: '',
      involves: [driver],
    })),
  )
}

function retirements(session: RaceSession, laps: LapsOf): Moment[] {
  return session.result
    .filter((row) => row.outcome === 'retired')
    .map((row) => ({
      what: 'retired' as const,
      lap: Math.max(1, ...laps(row.driver).keys()),
      driver: row.driver,
      other: null,
      text: '',
      involves: [row.driver],
    }))
}

function flags(session: RaceSession): Moment[] {
  return session.intervals
    .filter(({ state }) => state !== 'green' && state !== 'yellow')
    .map((interval) => ({
      what: 'flag' as const,
      lap: leadersLapAt(session, interval.startMs),
      driver: null,
      other: null,
      text: interval.state,
      involves: null,
    }))
}

/** One more than the most laps any car had finished by then. */
function leadersLapAt(session: RaceSession, atMs: number): number {
  const done = session.laps.filter((lap) => lap.endMs !== null && lap.endMs <= atMs)
  return Math.max(0, ...done.map((lap) => lap.lap)) + 1
}

function notices(session: RaceSession): Moment[] {
  return session.notices.flatMap((notice) => {
    const driver = notice.drivers[0]
    if (notice.lap === null || !driver || notice.flag === 'blue') return []
    if (notice.text.includes('DELETED')) return []
    return [
      {
        what: 'notice' as const,
        lap: notice.lap,
        driver,
        other: null,
        text: notice.text,
        involves: notice.drivers,
      },
    ]
  })
}

/** Notices of one lap compare as equal, so they stay in the order race control sent them. */
function inOrder(x: Moment, y: Moment): number {
  const names = (m: Moment) => (m.what === 'notice' ? '' : `${m.driver} ${m.other}`)
  const [first, second] = [names(x), names(y)]
  return (
    x.lap - y.lap ||
    KINDS.indexOf(x.what) - KINDS.indexOf(y.what) ||
    (first < second ? -1 : Number(first > second))
  )
}

function toRow(moment: Moment): Row {
  return {
    what: name(moment.what),
    lap: lapValue(moment.lap),
    driver: orNull(moment.driver, driverValue),
    other: orNull(moment.other, driverValue),
    state: moment.what === 'flag' ? name(moment.text) : null,
    text: moment.what === 'notice' ? { is: 'quote', text: moment.text } : null,
  }
}
