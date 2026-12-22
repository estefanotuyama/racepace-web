import type { Season, Weekend } from '../session'
import {
  driver,
  type Evidence,
  evidence,
  name,
  orNull,
  place,
  points,
  type Row,
  team,
} from './evidence'

type Kind = 'drivers' | 'teams'
type Total = { name: string; points: number }

/** The most one driver or one team can still score at a race and at a sprint. */
const MOST_POINTS = { drivers: { race: 25, sprint: 8 }, teams: { race: 43, sprint: 15 } }

/** Points after every round for two names, who led between them, and when the title was settled. */
export function seasonStory(season: Season, kind: Kind, pair: [string, string]): Evidence {
  const [a, b] = pair
  const known =
    kind === 'drivers' ? season.drivers.map((d) => d.code) : season.teams.map((t) => t.id)
  if (a === b || !known.includes(a) || !known.includes(b)) {
    throw new Error(`${a} and ${b} are not two ${kind} of ${season.year}`)
  }
  const who = kind === 'drivers' ? driver : team
  const rounds = season.weekends.map((weekend) => {
    const [first, second] = [pointsOf(weekend, kind, a), pointsOf(weekend, kind, b)]
    const leader = first === second ? null : first > second ? a : b
    return { round: weekend.round, first, second, leader }
  })
  const table: Row[] = rounds.map((row) => ({
    round: name(`${row.round}`),
    first: points(row.first),
    second: points(row.second),
    leader: orNull(row.leader, who),
  }))
  const changes: Row[] = []
  let leading: string | null = null
  for (const { round, leader } of rounds) {
    if (leader && leading && leader !== leading) {
      changes.push({ round: name(`${round}`), leader: who(leader) })
    }
    leading = leader ?? leading
  }
  const settled = titleSettled(season, kind)
  const last = season.weekends.at(-1)
  return evidence({
    calculation: 'season',
    names: [kind, a, b],
    view: {
      page: 'season',
      year: season.year,
      round: last?.round ?? 1,
      standings: { of: kind, names: pair },
    },
    outcome: {
      found: true,
      values: {
        first: who(a),
        second: who(b),
        firstPlace: orNull(placeOf(last, kind, a), place),
        secondPlace: orNull(placeOf(last, kind, b), place),
        champion: orNull(settled?.name, who),
        settledInRound: orNull(settled?.round, (round) => name(`${round}`)),
        settledAt: orNull(season.weekends.find((w) => w.round === settled?.round)?.name, name),
      },
      tables: { rounds: table, changes },
    },
  })
}

function titleSettled(season: Season, kind: Kind): { round: number; name: string } | null {
  const most = MOST_POINTS[kind]
  for (const weekend of season.weekends) {
    const [first, second] = totals(weekend, kind)
    const left = season.weekends
      .filter((later) => later.round > weekend.round)
      .flatMap((later) => later.sessions)
      .reduce(
        (sum, { id }) => sum + (id === 'race' ? most.race : id === 'sprint' ? most.sprint : 0),
        0,
      )
    if (first && second && first.points - second.points > left) {
      return { round: weekend.round, name: first.name }
    }
  }
  return null
}

function totals(weekend: Weekend, kind: Kind): Total[] {
  const rows =
    kind === 'drivers'
      ? weekend.drivers.map((row) => ({ name: row.driver, points: row.points }))
      : weekend.teams.map((row) => ({ name: row.team, points: row.points }))
  return rows.sort((x, y) => y.points - x.points)
}

/** Somebody not in the standings yet has scored nothing. */
function pointsOf(weekend: Weekend, kind: Kind, name: string): number {
  return totals(weekend, kind).find((row) => row.name === name)?.points ?? 0
}

function placeOf(weekend: Weekend | undefined, kind: Kind, name: string): number | null {
  const index = weekend ? totals(weekend, kind).findIndex((row) => row.name === name) : -1
  return index < 0 ? null : index + 1
}

export type StandingsRow = {
  /** A driver's code or a team's id. */
  name: string
  points: number
  /** Points since the round before, so a sprint and its race count together. */
  gained: number
}

/** The championship after a round, best first. */
export function standingsAfter(
  season: Season,
  of: 'drivers' | 'teams',
  round: number,
): StandingsRow[] {
  const rows = (at: number) => {
    const weekend = season.weekends.find((one) => one.round === at)
    return of === 'drivers'
      ? (weekend?.drivers ?? []).map(({ driver, points }) => ({ name: driver, points }))
      : (weekend?.teams ?? []).map(({ team, points }) => ({ name: team, points }))
  }
  const before = new Map(rows(round - 1).map((row) => [row.name, row.points]))
  return rows(round).map((row) => ({ ...row, gained: row.points - (before.get(row.name) ?? 0) }))
}
