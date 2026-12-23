import { standingsAfter } from '@racepace/core/analysis'
import type { Season } from '@racepace/core/session'
import type { Command, View } from '@racepace/core/view'
import { gainedText } from '../ui'

type SeasonView = Extract<View, { page: 'season' }>

type Props = {
  season: Season
  view: SeasonView
  colourOf: (name: string) => string
  nameOf: (name: string) => string
  send: (command: Command) => void
}

/** The championship after the chosen round. Pressing a name draws it on the chart, or removes it. */
export function SeasonList({ season, view, colourOf, nameOf, send }: Props) {
  const { of, names } = view.standings
  const rows = standingsAfter(season, of, view.round)
  const show = (kind: typeof of, chosen: readonly string[]) =>
    send({ do: 'show-standings', standings: { of: kind, names: [...chosen] } })
  return (
    <section className="standings" aria-label="Championship">
      <div className="tabs">
        {(['drivers', 'teams'] as const).map((kind) => (
          <button
            key={kind}
            type="button"
            aria-pressed={of === kind}
            onClick={() => {
              const top = standingsAfter(season, kind, season.weekends.length).slice(0, 4)
              if (kind !== of)
                show(
                  kind,
                  top.map((row) => row.name),
                )
            }}
          >
            {kind === 'drivers' ? 'Drivers' : 'Teams'}
          </button>
        ))}
      </div>
      <p className="list-note">
        Round {view.round} of {season.weekends.length}, + from this weekend
      </p>
      <ol>
        {rows.map(({ name, points, gained }, i) => {
          const isShown = names.includes(name)
          return (
            <li key={name}>
              <button
                type="button"
                className="row"
                aria-pressed={isShown}
                onClick={() =>
                  show(of, isShown ? names.filter((other) => other !== name) : [...names, name])
                }
              >
                <span className="row-place">{i + 1}</span>
                <span className="row-team" style={{ background: colourOf(name) }} />
                <span className="row-team-name">{nameOf(name)}</span>
                <span className="row-note">{gainedText(gained)}</span>
                <span className="row-value">
                  <b>{points}</b>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
