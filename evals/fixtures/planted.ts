import { type RaceSession, sessionSchema } from '@racepace/core/session'

/**
 * A race that never happened, so nobody can answer from memory. The truth was put in by hand:
 *
 * - Kovar is 0.300 s a lap faster than Adeyemi on equal tyres.
 * - Kovar stops twice and loses eight laps behind another car. Adeyemi stops once and wins. So
 *   an average of all laps says that Adeyemi was faster.
 * - Solberg and Mirza are equally fast.
 */
const LAPS = 45
const BASE_MS = 92_000
const TYRE_AGE_MS = 35
const PIT_IN_MS = 4_000
const PIT_OUT_MS = 18_000
const LIGHTS_OUT_MS = 600_000

type Plan = { offsetMs: number; stops: number[]; heldUp: [number, number, number] | null }
const PLANS: Record<string, Plan> = {
  ADE: { offsetMs: 0, stops: [23], heldUp: null },
  KOV: { offsetMs: -300, stops: [12, 31], heldUp: [13, 20, 950] },
  SOL: { offsetMs: 650, stops: [22], heldUp: null },
  MIR: { offsetMs: 650, stops: [24], heldUp: null },
}
const NAMES: Record<string, [string, string, string]> = {
  ADE: ['Tunde', 'Adeyemi', 'mercedes'],
  KOV: ['Petr', 'Kovar', 'ferrari'],
  SOL: ['Ida', 'Solberg', 'mclaren'],
  MIR: ['Omar', 'Mirza', 'williams'],
}

/** Small and different for every lap, but the same on every run. */
const wobble = (driver: number, lap: number) => ((lap * 37 + driver * 53) % 121) - 60

export function plantedRace(): RaceSession {
  const laps = Object.entries(PLANS).flatMap(([driver, plan], i) => drive(driver, plan, i))
  const endOf = (driver: string, lap: number) =>
    laps.find((row) => row.driver === driver && row.lap === lap)?.endMs ?? 0
  const orderAfter = (lap: number) =>
    Object.keys(PLANS).sort((x, y) => endOf(x, lap) - endOf(y, lap))
  const finish = orderAfter(LAPS)
  const winner = finish[0] ?? ''
  const race = sessionSchema.parse({
    formatVersion: 1,
    kind: 'race',
    year: 2026,
    weekend: 'planted',
    session: 'race',
    entries: Object.entries(NAMES).map(([driver, [firstName, lastName, team]], i) => ({
      driver,
      number: 90 + i,
      firstName,
      lastName,
      team,
      hasPositions: false,
    })),
    laps: laps.map((row) => ({ ...row, position: orderAfter(row.lap).indexOf(row.driver) + 1 })),
    intervals: [{ state: 'green', startMs: LIGHTS_OUT_MS, endMs: endOf(finish[3] ?? '', LAPS) }],
    notices: [],
    lacks: [],
    lapsPlanned: LAPS,
    lightsOutMs: LIGHTS_OUT_MS,
    result: finish.map((driver, i) => ({
      driver,
      position: i + 1,
      outcome: 'finished',
      classified: true,
      lapsCompleted: LAPS,
      grid: Object.keys(PLANS).indexOf(driver) + 1,
      points: [25, 18, 15, 12][i],
      timeMs: endOf(driver, LAPS) - LIGHTS_OUT_MS,
      gapMs: endOf(driver, LAPS) - endOf(winner, LAPS),
      roadGapMs: endOf(driver, LAPS) - endOf(winner, LAPS),
      penaltyMs: 0,
    })),
  })
  if (race.kind !== 'race') throw new Error('The planted race must be a race')
  return race
}

function drive(driver: string, { offsetMs, stops, heldUp }: Plan, i: number) {
  let atMs = LIGHTS_OUT_MS
  let age = 0
  let stint = 1
  return Array.from({ length: LAPS }, (_, n) => {
    const lap = n + 1
    age += 1
    const [from, to, lossMs] = heldUp ?? [0, 0, 0]
    const isIn = stops.includes(lap)
    const isOut = stops.includes(lap - 1)
    const timeMs =
      BASE_MS +
      offsetMs +
      age * TYRE_AGE_MS +
      wobble(i, lap) +
      (lap === 1 ? 5_000 + i * 400 : 0) +
      (lap >= from && lap <= to ? lossMs : 0) +
      (isIn ? PIT_IN_MS : 0) +
      (isOut ? PIT_OUT_MS : 0)
    const startMs = atMs
    atMs += timeMs
    const row = {
      driver,
      lap,
      startMs,
      endMs: atMs,
      timeMs,
      sectorsMs: [null, null, null],
      tyre: stint % 2 ? 'medium' : 'hard',
      tyreAgeLaps: age,
      stint,
      pitInMs: isIn ? atMs - 1_000 : null,
      pitOutMs: isOut ? startMs + PIT_OUT_MS : null,
      track: ['green'],
      deleted: false,
      segment: null,
    }
    if (isIn) {
      age = 0
      stint += 1
    }
    return row
  })
}
