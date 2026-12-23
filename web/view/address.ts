import type {
  PracticeSession,
  QualifyingSession,
  RaceSession,
  Season,
} from '@racepace/core/session'
import { type View, viewSchema } from '@racepace/core/view'

export type RaceView = Extract<View, { page: 'race' }>
export type QualifyingView = Extract<View, { page: 'qualifying' }>
export type PracticeView = Extract<View, { page: 'practice' }>
export type SeasonView = Extract<View, { page: 'season' }>

/** `/2026/abu-dhabi/race` in parts. Missing parts are null. */
export type Place = { year: number; weekend: string | null; session: string | null }

/** Every season that has files, the latest first. A new one is added here when they are ready. */
export const YEARS = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018] as const
export const LATEST_YEAR = YEARS[0]

export function placeIn(pathname: string): Place {
  const [year, weekend, session] = pathname.split('/').filter(Boolean)
  return {
    year: /^\d{4}$/.test(year ?? '') ? Number(year) : LATEST_YEAR,
    weekend: weekend ?? null,
    session: session ?? null,
  }
}

/** The view an address describes. What it leaves out, or gets wrong, comes from `start`. */
export function raceViewIn(search: string, start: RaceView, session: RaceSession): RaceView {
  const given = new URLSearchParams(search)
  const list = (name: string) => given.get(name)?.split(',').filter(Boolean)
  const range = given.get('laps')?.split('-').map(Number)
  const asked = viewSchema.safeParse({
    ...start,
    pair: list('pair') ?? start.pair,
    others: list('with') ?? start.others,
    laps: range ?? start.laps,
    rules: list('rules') ?? start.rules,
    chart: given.get('chart') ?? start.chart,
    tab: given.get('tab') ?? start.tab,
    atLap: given.has('lap') ? Number(given.get('lap')) : start.atLap,
  })
  if (!asked.success || asked.data.page !== 'race') return start
  const { pair, others, laps, atLap } = asked.data
  const entered = new Set(session.entries.map((entry) => entry.driver))
  const exists =
    [...pair, ...others].every((driver) => entered.has(driver)) &&
    Math.max(laps?.[1] ?? 0, atLap ?? 0) <= session.lapsPlanned
  return exists ? asked.data : start
}

/** Only what differs from the start, so a link stays short. */
export function raceAddress(view: RaceView, start: RaceView): string {
  const parts: [string, string | null][] = [
    ['pair', view.pair.join() === start.pair.join() ? null : view.pair.join()],
    ['with', view.others.join() || null],
    ['laps', view.laps?.join('-') ?? null],
    ['rules', view.rules.join() || null],
    ['chart', view.chart === start.chart ? null : view.chart],
    ['tab', view.tab === start.tab ? null : view.tab],
    ['lap', view.atLap === start.atLap || view.atLap === null ? null : `${view.atLap}`],
  ]
  return withParts(`/${view.year}/${view.weekend}/${view.session}`, parts)
}

export function seasonViewIn(search: string, start: SeasonView, season: Season): SeasonView {
  const given = new URLSearchParams(search)
  const teams = given.get('teams')?.split(',').filter(Boolean)
  const drivers = given.get('drivers')?.split(',').filter(Boolean)
  const asked = viewSchema.safeParse({
    ...start,
    round: given.has('round') ? Number(given.get('round')) : start.round,
    standings: teams
      ? { of: 'teams', names: teams }
      : drivers
        ? { of: 'drivers', names: drivers }
        : start.standings,
  })
  if (!asked.success || asked.data.page !== 'season') return start
  const { round, standings } = asked.data
  const known = new Set(
    standings.of === 'teams'
      ? season.teams.map((team) => team.id)
      : season.drivers.map((driver) => driver.code),
  )
  const exists =
    standings.names.every((name) => known.has(name)) &&
    season.weekends.some((weekend) => weekend.round === round)
  return exists ? asked.data : start
}

export function seasonAddress({ year, round, standings }: SeasonView, start: SeasonView): string {
  const { of, names } = standings
  const isStart = of === start.standings.of && names.join() === start.standings.names.join()
  return withParts(`/${year}`, [
    [of, isStart ? null : names.join()],
    ['round', round === start.round ? null : `${round}`],
  ])
}

/** `?laps=NOR-23,RUS-21` */
export function qualifyingViewIn(
  search: string,
  start: QualifyingView,
  session: QualifyingSession,
): QualifyingView {
  const asked = new URLSearchParams(search).get('laps')?.split(',') ?? []
  const [first, second] = asked.map((one) => {
    const [driver = '', lap] = one.split('-')
    // Without a number it is somebody who has no lap to show.
    if (!lap) return session.entries.some((e) => e.driver === driver) ? { driver, lap: null } : null
    const row = session.laps.find((r) => r.driver === driver && `${r.lap}` === lap)
    return row && row.timeMs !== null ? { driver: row.driver, lap: row.lap } : null
  })
  const isSame = first?.driver === second?.driver && first?.lap === second?.lap
  return first && second && !isSame ? { ...start, first, second } : start
}

export function qualifyingAddress(view: QualifyingView, start: QualifyingView): string {
  const said = ({ first, second }: QualifyingView) =>
    [first, second].map(({ driver, lap }) => (lap === null ? driver : `${driver}-${lap}`)).join()
  return withParts(`/${view.year}/${view.weekend}/${view.session}`, [
    ['laps', said(view) === said(start) ? null : said(view)],
  ])
}

export function practiceViewIn(
  search: string,
  start: PracticeView,
  session: PracticeSession,
): PracticeView {
  const drivers = new URLSearchParams(search).get('drivers')?.split(',').filter(Boolean)
  if (!drivers) return start
  const entered = new Set(session.entries.map((entry) => entry.driver))
  return drivers.every((driver) => entered.has(driver))
    ? { ...start, drivers: [...new Set(drivers)] }
    : start
}

export function practiceAddress(view: PracticeView, start: PracticeView): string {
  const isStart = view.drivers.join() === start.drivers.join()
  return withParts(`/${view.year}/${view.weekend}/${view.session}`, [
    ['drivers', isStart ? null : view.drivers.join()],
  ])
}

/** Leaves out what is null. An empty list is said, because it differs from saying nothing. */
function withParts(path: string, parts: readonly [string, string | null][]): string {
  const said = parts.flatMap(([name, value]) => (value === null ? [] : [`${name}=${value}`]))
  return said.length ? `${path}?${said.join('&')}` : path
}
