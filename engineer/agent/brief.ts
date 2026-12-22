import type { Season, Session } from '@racepace/core/session'
import type { Data } from '../tools'

/** What the engineer knows before it looks anything up: who, where, and what is missing. */
export function brief({ season, session }: Data): string {
  if (!session) return seasonBrief(season)
  const weekend = season.weekends.find((row) => row.id === session.weekend)
  const teams = new Map(season.teams.map((team) => [team.id, team.name]))
  const places = new Map(session.result.map((row) => [row.driver, row.position]))
  const drivers = [...session.entries]
    .sort((x, y) => (places.get(x.driver) ?? 99) - (places.get(y.driver) ?? 99))
    .map((e) => `${e.driver} ${e.firstName} ${e.lastName}, ${teams.get(e.team) ?? e.team}`)
  return [
    `# The session`,
    `${weekend?.name ?? session.weekend} ${session.year}, ${session.session}. Round ${weekend?.round ?? 'unknown'} of ${season.weekends.length}.`,
    ...about(session),
    `Drivers, in the order of the result:`,
    ...drivers,
  ].join('\n')
}

function about(session: Session): string[] {
  const lines: string[] = []
  if ('lapsPlanned' in session) lines.push(`${session.lapsPlanned} laps.`)
  const lost = session.entries.filter((entry) => !entry.hasPositions).length
  if (lost) lines.push(`No car positions for ${lost} of ${session.entries.length} cars.`)
  return lines
}

function seasonBrief(season: Season): string {
  const standings = season.weekends.at(-1)?.drivers ?? []
  const placeOf = (code: string) => standings.findIndex((row) => row.driver === code)
  const drivers = [...season.drivers].sort((x, y) => placeOf(x.code) - placeOf(y.code))
  return [
    '# The season',
    `${season.year}, ${season.weekends.length} rounds: ${season.weekends.map((w) => `${w.round} ${w.name}`).join(', ')}.`,
    `Drivers, in the order of the final standings: ${drivers.map((d) => `${d.code} ${d.lastName}`).join(', ')}.`,
    `Teams: ${season.teams.map((t) => `${t.id} ${t.name}`).join(', ')}.`,
  ].join('\n')
}
