import { fastestLapPoint, pointsByPlace } from '../rules'
import type { RaceSession, Season } from '../session'
import {
  driver as driverValue,
  type Evidence,
  evidence,
  place,
  points,
  type Row,
  team as teamValue,
  time,
  type Value,
} from './evidence'
import { expectAskable, raceView } from './laps'

type Standing = { name: string; points: number }

/** The result and the championship without the time one driver was given after the finish. */
export function withoutPenalty(session: RaceSession, season: Season, who: string): Evidence {
  expectAskable(session, [who])
  const { result } = session
  const own = result.find((row) => row.driver === who)
  if (!own) throw new Error(`${who} is not in this result`)
  const common = {
    calculation: 'without-penalty',
    names: [who],
    view: raceView(session, [who], { tab: 'points' }),
  }
  const cantTell = (reason: 'no-official-time' | 'no-penalty' | 'unusual-points') =>
    evidence({ ...common, outcome: { found: false, reason, values: {} } })

  const table = pointsByPlace(session.year, session.kind)
  const extra = fastestLapPoint(session)
  const pointsFor = (row: { driver: string; classified: boolean }, position: number) => {
    if (!row.classified) return 0
    const hasExtra = extra?.driver === row.driver && position <= extra.places
    return (table[position - 1] ?? 0) + (hasExtra ? extra.points : 0)
  }
  if (own.penaltyMs === null) return cantTell('no-official-time')
  if (own.penaltyMs === 0) return cantTell('no-penalty')
  if (result.some((row) => row.points !== pointsFor(row, row.position))) {
    return cantTell('unusual-points')
  }

  const finish = (row: (typeof result)[number]) =>
    (row.timeMs ?? Number.POSITIVE_INFINITY) - (row.driver === who ? (own.penaltyMs ?? 0) : 0)
  const reordered = result
    .filter((row) => row.classified)
    .sort((x, y) => y.lapsCompleted - x.lapsCompleted || compare(finish(x), finish(y)))
  const changes = reordered
    .map((row, i) => ({ row, position: i + 1, points: pointsFor(row, i + 1) }))
    .filter(({ row, ...now }) => now.position !== row.position || now.points !== row.points)

  const teamOf = new Map(session.entries.map((entry) => [entry.driver, entry.team]))
  const [driverChange, teamChange] = [new Map<string, number>(), new Map<string, number>()]
  for (const { row, points: now } of changes) {
    const team = teamOf.get(row.driver)
    driverChange.set(row.driver, now - row.points)
    if (team) teamChange.set(team, (teamChange.get(team) ?? 0) + now - row.points)
  }
  const after = season.weekends.find((weekend) => weekend.id === session.weekend)
  if (!after) throw new Error(`${session.weekend} is not in the ${season.year} season`)
  const drivers = after.drivers.map((row) => ({ name: row.driver, points: row.points }))
  const teams = after.teams.map((row) => ({ name: row.team, points: row.points }))

  return evidence({
    ...common,
    outcome: {
      found: true,
      values: { penalty: time(own.penaltyMs) },
      tables: {
        result: changes.map(({ row, position, points: now }) => ({
          driver: driverValue(row.driver),
          place: place(row.position),
          placeWithout: place(position),
          points: points(row.points),
          pointsWithout: points(now),
        })),
        drivers: championship(drivers, driverChange, driverValue),
        teams: championship(teams, teamChange, teamValue),
      },
    },
  })
}

function championship(
  standings: Standing[],
  change: ReadonlyMap<string, number>,
  who: (name: string) => Value,
): Row[] {
  return standings
    .map((row, i) => ({ ...row, was: i + 1, now: row.points + (change.get(row.name) ?? 0) }))
    .sort((x, y) => y.now - x.now)
    .map((row, i) => ({ ...row, position: i + 1 }))
    .filter((row) => row.position !== row.was || row.now !== row.points)
    .map((row) => ({
      name: who(row.name),
      place: place(row.was),
      placeWithout: place(row.position),
      points: points(row.points),
      pointsWithout: points(row.now),
    }))
}

/** Infinity minus infinity is not a number, so cars without a time compare as equal. */
const compare = (x: number, y: number) => (x === y ? 0 : x - y)
