import { z } from 'zod'
import { RULES } from '../rules'
import { driverCode, position, teamId, weekendId, year } from '../session'

/** An inclusive range of laps. */
export const lapRange = z
  .tuple([position, position])
  .refine(([from, to]) => from <= to, 'The first lap must not come after the last')
export type LapRange = z.infer<typeof lapRange>

export const driverLap = z.strictObject({ driver: driverCode, lap: position })
export type DriverLap = z.infer<typeof driverLap>

const pair = z
  .tuple([driverCode, driverCode])
  .refine(([a, b]) => a !== b, 'A driver cannot be compared with themselves')
const once = (list: readonly string[]) => new Set(list).size === list.length
/** More than any session has. A view travels into the engineer's prompt, so its size has an end. */
const MOST_NAMES = 40
const LONGEST_ID = 40
const drivers = z.array(driverCode).max(MOST_NAMES).refine(once, 'A driver is listed twice')
const rules = z.array(z.enum(RULES)).refine(once, 'A rule is listed twice')
const place = { year, weekend: weekendId.max(LONGEST_ID) }

const raceView = z
  .strictObject({
    page: z.literal('race'),
    ...place,
    session: z.enum(['race', 'sprint']),
    /** The two drivers every comparison is about. */
    pair,
    /** Others drawn as thin lines, for context only. */
    others: drivers,
    /** Null shows the whole race. */
    laps: lapRange.nullable(),
    rules,
    chart: z.enum(['gap', 'pace']),
    tab: z.enum(['result', 'order', 'pace', 'points']),
    /** The replay is at the end of this lap. */
    atLap: position.nullable(),
  })
  .refine((view) => !view.others.some((driver) => view.pair.includes(driver)), {
    message: 'A compared driver cannot be in the background too',
    path: ['others'],
  })
/** Null when the driver has no timed lap. */
const chosenLap = z.strictObject({ driver: driverCode, lap: position.nullable() })
type Laps = Record<'first' | 'second', z.infer<typeof chosenLap>>
const areTwoLaps = ({ first, second }: Laps) =>
  first.driver !== second.driver || first.lap !== second.lap
const SAME_LAP = 'A lap cannot be compared with itself'
const qualifyingView = z
  .strictObject({
    page: z.literal('qualifying'),
    ...place,
    session: z.enum(['qualifying', 'sprint-qualifying']),
    first: chosenLap,
    second: chosenLap,
  })
  .refine(areTwoLaps, SAME_LAP)
const practiceView = z.strictObject({
  page: z.literal('practice'),
  ...place,
  session: z.enum(['practice-1', 'practice-2', 'practice-3']),
  drivers,
})
const standings = z.discriminatedUnion('of', [
  z.strictObject({ of: z.literal('drivers'), names: drivers }),
  z.strictObject({
    of: z.literal('teams'),
    names: z.array(teamId.max(LONGEST_ID)).max(MOST_NAMES).refine(once, 'A team is listed twice'),
  }),
])
const seasonView = z.strictObject({ page: z.literal('season'), year, round: position, standings })

/** Everything that decides what is on screen. It is plain data, so it fits in a link. */
export const viewSchema = z.discriminatedUnion('page', [
  raceView,
  qualifyingView,
  practiceView,
  seasonView,
])
export type View = z.infer<typeof viewSchema>

/** The only way to change a view. A button and the engineer send the same ones. */
export const commandSchema = z.discriminatedUnion('do', [
  z.strictObject({ do: z.literal('compare-drivers'), drivers: pair }),
  z.strictObject({ do: z.literal('show-others'), drivers }),
  z.strictObject({ do: z.literal('choose-laps'), laps: lapRange.nullable() }),
  z.strictObject({ do: z.literal('choose-rules'), rules }),
  z.strictObject({ do: z.literal('show-chart'), chart: raceView.shape.chart }),
  z.strictObject({ do: z.literal('show-tab'), tab: raceView.shape.tab }),
  z.strictObject({ do: z.literal('go-to-lap'), lap: position }),
  z
    .strictObject({ do: z.literal('compare-laps'), first: driverLap, second: driverLap })
    .refine(areTwoLaps, SAME_LAP),
  z.strictObject({ do: z.literal('show-runs'), drivers }),
  z.strictObject({ do: z.literal('go-to-round'), round: position }),
  z.strictObject({ do: z.literal('show-standings'), standings }),
  z.strictObject({ do: z.literal('restore'), view: viewSchema }),
])
export type Command = z.infer<typeof commandSchema>

/** The new view, or null when the command does not exist on this page. */
export function applyCommand(view: View, command: Command): View | null {
  if (command.do === 'restore') return command.view
  switch (view.page) {
    case 'race':
      return changeRace(view, command)
    case 'qualifying':
      return command.do === 'compare-laps'
        ? { ...view, first: command.first, second: command.second }
        : null
    case 'practice':
      return command.do === 'show-runs' ? { ...view, drivers: command.drivers } : null
    case 'season':
      if (command.do === 'go-to-round') return { ...view, round: command.round }
      return command.do === 'show-standings' ? { ...view, standings: command.standings } : null
  }
}

function changeRace(view: z.infer<typeof raceView>, command: Command): View | null {
  switch (command.do) {
    case 'compare-drivers':
      return {
        ...view,
        pair: command.drivers,
        others: view.others.filter((driver) => !command.drivers.includes(driver)),
      }
    case 'show-others':
      return { ...view, others: command.drivers.filter((driver) => !view.pair.includes(driver)) }
    case 'choose-laps':
      return { ...view, laps: command.laps }
    case 'choose-rules':
      return { ...view, rules: command.rules }
    case 'show-chart':
      return { ...view, chart: command.chart }
    case 'show-tab':
      return { ...view, tab: command.tab }
    case 'go-to-lap':
      return { ...view, atLap: command.lap }
    default:
      return null
  }
}
