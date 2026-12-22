import type { RaceSession } from '@racepace/core/session'
import { type View, viewSchema } from '@racepace/core/view'

export type RaceView = Extract<View, { page: 'race' }>

/** `/2026/abu-dhabi/race` in parts. Missing parts are null. */
export type Place = { year: number; weekend: string | null; session: string | null }

export const LATEST_YEAR = 2026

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
  const said = parts.flatMap(([name, value]) => (value ? [`${name}=${value}`] : []))
  const path = `/${view.year}/${view.weekend}/${view.session}`
  return said.length ? `${path}?${said.join('&')}` : path
}
