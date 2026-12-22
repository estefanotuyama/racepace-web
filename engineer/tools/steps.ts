import type { Rule } from '@racepace/core/rules'
import type { Season, Session } from '@racepace/core/session'
import type { LapRange } from '@racepace/core/view'

type Names = readonly string[]
type ChosenLap = { driver: string; segment: string }

const RULES: Record<Rule, string> = {
  'same-tyre': ' on the same tyre',
  'clear-air': ' in clear air',
}

/** What the visitor reads while a tool works, in the names they know. */
export function stepsIn(season: Season, session: Session | null) {
  const known = new Map([
    ...season.teams.map((team) => [team.id, team.name] as const),
    ...season.drivers.map((driver) => [driver.code, driver.lastName] as const),
    ...(session?.entries ?? []).map((entry) => [entry.driver, entry.lastName] as const),
  ])
  const nameOf = (code: string) => known.get(code) ?? code
  /** A long list says less than its length. */
  const list = (codes: Names) =>
    codes.length > 3
      ? `${codes.length} drivers`
      : codes
          .map(nameOf)
          .join(', ')
          .replace(/, ([^,]*)$/, ' and $1')
  const during = (laps: LapRange | null) => (laps ? `, ${lapsText(laps)}` : '')
  const lapOf = ({ driver, segment }: ChosenLap) => `${nameOf(driver)}’s ${segment} lap`
  return {
    facts: (drivers: Names) => `Looking up the result of ${list(drivers)}`,
    pace: (pair: Names, laps: LapRange | null, rules: readonly Rule[]) =>
      `Comparing the pace of ${list(pair)}${rules.map((rule) => RULES[rule]).join('')}${during(laps)}`,
    gap: (pair: Names, laps: LapRange | null) =>
      `Following the gap between ${list(pair)}${during(laps)}`,
    moments: (laps: LapRange, drivers: Names | null) =>
      `Going through ${lapsText(laps)}${drivers ? ` for ${list(drivers)}` : ''}`,
    penalty: (driver: string) => `Taking away ${nameOf(driver)}’s penalty`,
    laps: (first: ChosenLap, second: ChosenLap) =>
      `Comparing ${lapOf(first)} with ${lapOf(second)}`,
    runs: (drivers: Names | null) =>
      `Comparing the long runs${drivers ? ` of ${list(drivers)}` : ''}`,
    story: (pair: Names) => `Following the points of ${list(pair)}`,
    view: 'Changing what is on your screen',
  }
}

const lapsText = ([from, to]: LapRange) => (from === to ? `lap ${from}` : `laps ${from} to ${to}`)
