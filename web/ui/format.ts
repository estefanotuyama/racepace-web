import type { RaceSession, Season, Session } from '@racepace/core/session'

/** A gap the way people say it: 1.7 s, or 1:23.4 above a minute. */
export function gapText(ms: number): string {
  const seconds = Math.abs(ms) / 1000
  if (seconds < 60) return `${seconds.toFixed(1)} s`
  return `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(1).padStart(4, '0')}`
}

/** A difference per lap, where hundredths matter. */
export const paceText = (ms: number) => `${(Math.abs(ms) / 1000).toFixed(2)} s`

export function lapTimeText(ms: number): string {
  return `${Math.floor(ms / 60_000)}:${((ms % 60_000) / 1000).toFixed(3).padStart(6, '0')}`
}

export function namesOf(session: Session): (driver: string) => string {
  const names = new Map(session.entries.map((entry) => [entry.driver, entry.lastName]))
  return (driver) => names.get(driver) ?? driver
}

/** Last names of drivers and names of teams, for a whole season. */
export function seasonNames(season: Season): (name: string) => string {
  const names = new Map([
    ...season.teams.map((team) => [team.id, team.name] as const),
    ...season.drivers.map((driver) => [driver.code, driver.lastName] as const),
  ])
  return (name) => names.get(name) ?? name
}

/** `Abu Dhabi`, without the words every weekend has. */
export const weekendName = (name: string) => name.replace(' Grand Prix', '')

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
