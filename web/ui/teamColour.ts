import type { Season, Session } from '@racepace/core/session'

/** The day ground, which team colours have to stand out from. */
const GROUND = '#e4e7e4'
const ENOUGH_CONTRAST = 2.3
const UNKNOWN = '#7b8186'

/** A driver's colour in this session. Teammates share it, so a name is always next to it. */
export function coloursOf(season: Season, session: Session): (driver: string) => string {
  const teams = new Map(season.teams.map((team) => [team.id, standOut(team.colour)]))
  const colours = new Map(session.entries.map((e) => [e.driver, teams.get(e.team) ?? UNKNOWN]))
  return (driver) => colours.get(driver) ?? UNKNOWN
}

/** The same for a whole season: teams by their id, drivers by the last team they raced for. */
export function seasonColours(season: Season): (name: string) => string {
  const colours = new Map(season.teams.map((team) => [team.id, standOut(team.colour)]))
  for (const { drivers } of season.weekends) {
    for (const { driver, team } of drivers) {
      if (team) colours.set(driver, colours.get(team) ?? UNKNOWN)
    }
  }
  return (name) => colours.get(name) ?? UNKNOWN
}

/** Darkens an official colour only until it can be seen on the page. White becomes a light grey. */
function standOut(colour: string): string {
  const ground = luminance(channels(GROUND))
  let rgb = channels(colour)
  while ((ground + 0.05) / (luminance(rgb) + 0.05) < ENOUGH_CONTRAST) {
    rgb = rgb.map((channel) => channel * 0.97)
  }
  return `#${rgb.map((channel) => Math.round(channel).toString(16).padStart(2, '0')).join('')}`
}

const channels = (colour: string): number[] =>
  [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16))

function luminance(rgb: readonly number[]): number {
  const [r = 0, g = 0, b = 0] = rgb.map((channel) => {
    const share = channel / 255
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
