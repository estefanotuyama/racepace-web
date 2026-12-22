import type { Evidence } from '@racepace/core/analysis'
import type { Lap } from '@racepace/core/session'

/** One of the two laps, by its name on the page. */
export type SectorLap = { name: string; driver: string; colour: string; lap: Lap }

type Pair = { comparison: Evidence; first: SectorLap; second: SectorLap }

const isLapOf = (value: Evidence['outcome']['values'][string], { driver, lap }: SectorLap) =>
  value?.is === 'driver-lap' && value.driver === driver && value.lap === lap.lap

/** Which of the two laps was faster, and by how much. */
export function FasterBy({ comparison, first, second }: Pair) {
  const { faster, by } = comparison.outcome.values
  if (by?.is !== 'time') return null
  const who = isLapOf(faster ?? null, second) ? second : first
  return <b>{by.ms === 0 ? 'Equally fast' : `${who.name} faster by ${seconds(by.ms)}`}</b>
}

/** The official sector times of both laps. */
export function Sectors(props: Pair & { isSmall: boolean; left: number; widths: number[] | null }) {
  const { comparison, first, second, isSmall, left, widths } = props
  const { outcome } = comparison
  const rows = outcome.found ? (outcome.tables.sectors ?? []) : []
  return (
    <div className="sectors" style={{ paddingLeft: left }}>
      {rows.map(({ faster, by }, i) => {
        const who = faster ? (isLapOf(faster, first) ? first : second) : null
        const ms = by?.is === 'time' ? by.ms : null
        const [mine, other] = [first.lap.sectorsMs[i], second.lap.sectorsMs[i]]
        return (
          <div
            // biome-ignore lint/suspicious/noArrayIndexKey: a sector is its number
            key={i}
            className="sector"
            style={{ borderTopColor: who?.colour, flex: widths ? `0 0 ${widths[i]}px` : undefined }}
          >
            <b>
              {who && ms !== null
                ? isSmall
                  ? `${who.driver} ${seconds(ms)}`
                  : `${who.name} by ${seconds(ms)}`
                : ms === null
                  ? 'No time'
                  : 'Equal'}
            </b>
            <span className="quiet">
              Sector {i + 1}
              {!isSmall && mine != null && other != null && (
                <>
                  , {(mine / 1000).toFixed(3)} against {(other / 1000).toFixed(3)}
                </>
              )}
            </span>
          </div>
        )
      })}
    </div>
  )
}

const seconds = (ms: number) => `${(ms / 1000).toFixed(3)} s`
