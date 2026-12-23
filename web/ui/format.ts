import type { RaceSession, Season, Session } from '@racepace/core/session'

/** A gap the way people say it: 1.7 s, or 1:23.4 above a minute. */
export function gapText(ms: number): string {
  // Rounded before it is split, or 59.96 seconds would read as 60.0.
  const tenths = Math.round(Math.abs(ms) / 100)
  if (tenths < 600) return `${(tenths / 10).toFixed(1)} s`
  return `${Math.floor(tenths / 600)}:${((tenths % 600) / 10).toFixed(1).padStart(4, '0')}`
}

/** A difference per lap, where hundredths matter. */
export const paceText = (ms: number) => `${(Math.abs(ms) / 1000).toFixed(2)} s`

export function lapTimeText(ms: number): string {
  return `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(3).padStart(6, '0')}`
}

/** Points since the round before: +18, or -41 for a team that lost what it had. */
export const gainedText = (points: number) => `${points < 0 ? '' : '+'}${points}`

/** Last names of drivers and names of teams. */
export function namesOf(season: Season, session?: Session): (code: string) => string {
  const names = new Map([
    ...season.teams.map((team) => [team.id, team.name] as const),
    ...season.drivers.map((driver) => [driver.code, driver.lastName] as const),
    ...(session?.entries ?? []).map((entry) => [entry.driver, entry.lastName] as const),
  ])
  return (code) => names.get(code) ?? code
}

/** People call a race by where it is: Monza, Suzuka, Austin. */
export const weekendName = (weekend: Season['weekends'][number]) => weekend.city

const SESSIONS: Record<string, string> = {
  'practice-1': 'FP1',
  'practice-2': 'FP2',
  'practice-3': 'FP3',
  'sprint-qualifying': 'Sprint qualifying',
  sprint: 'Sprint',
  qualifying: 'Qualifying',
  race: 'Race',
}
export const sessionName = (id: string) => SESSIONS[id] ?? id

export const FLAGS: Record<
  RaceSession['intervals'][number]['state'],
  { name: string; colour: string }
> = {
  green: { name: 'Green flag', colour: 'var(--green-flag)' },
  yellow: { name: 'Yellow flag', colour: 'var(--yellow-flag)' },
  'safety-car': { name: 'Safety car', colour: 'var(--safety-car)' },
  'virtual-safety-car': { name: 'Virtual safety car', colour: 'var(--safety-car)' },
  red: { name: 'Red flag', colour: 'var(--red-flag)' },
}
