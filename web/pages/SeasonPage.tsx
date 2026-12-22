import { standingsAfter } from '@racepace/core/analysis'
import type { Season, Session, Weekend } from '@racepace/core/session'
import type { View } from '@racepace/core/view'
import { Suspense, use, useCallback, useMemo, useState } from 'react'
import { EngineerPanel, openingOf, seasonOpening } from '../engineer'
import { loadReplay, loadSession } from '../files'
import { Weekends } from '../picker'
import { SeasonList } from '../standings'
import { PointsChart } from '../timeline'
import { Catch, Loading, namesOf, seasonColours, weekendName } from '../ui'
import { LATEST_YEAR, seasonAddress, seasonViewIn } from '../view'
import { Welcome, wasWelcomed } from '../welcome'
import { BackToMine, Shell } from './Shell'
import { useScreen } from './useScreen'

type SeasonView = Extract<View, { page: 'season' }>

export function SeasonPage({ season }: { season: Season }) {
  const nameOf = useMemo(() => namesOf(season), [season])
  const colourOf = useMemo(() => seasonColours(season), [season])
  const opening = useMemo(() => seasonOpening(season, nameOf), [season, nameOf])
  const start = useMemo(() => startOf(season), [season])
  const { view, send, goBack, engineer } = useScreen<SeasonView>({
    first: () => seasonViewIn(window.location.search, start, season),
    addressOf: useCallback((next: SeasonView) => seasonAddress(next, start), [start]),
  })
  const { of, names } = view.standings
  const lines = names.map((name, i) => ({
    name,
    colour: colourOf(name),
    // The second of two teammates is dashed, because they share a colour.
    isDashed: names.slice(0, i).some((other) => colourOf(other) === colourOf(name)),
    points: season.weekends.map(
      ({ round }) =>
        standingsAfter(season, of, round).find((row) => row.name === name)?.points ?? 0,
    ),
  }))
  const [isTouring, setIsTouring] = useState(() => !wasWelcomed())
  const latest = season.weekends.findLast((weekend) => raceOf(weekend)?.files)
  return (
    <Shell
      names={{ picture: 'Season', list: 'Standings', engineer: 'Engineer' }}
      status={
        <button type="button" className="button button-tour" onClick={() => setIsTouring(true)}>
          Quick tour
        </button>
      }
    >
      <SeasonList {...{ season, view, colourOf, nameOf, send }} />
      <section className="stage season-stage" aria-label="Weekends">
        {latest && (
          <Catch instead={() => <p className="featured quiet">The latest race didn’t load</p>}>
            <Suspense
              fallback={
                <div className="featured featured-empty">
                  <Loading what="Loading the latest race" />
                </div>
              }
            >
              <Featured
                {...{ season, isTouring }}
                weekend={latest}
                onTourEnd={() => setIsTouring(false)}
              />
            </Suspense>
          </Catch>
        )}
        <Weekends season={season} session="race" open={null} />
      </section>
      <EngineerPanel {...{ opening, nameOf }} {...engineer} hint="Ask about this season" />
      <PointsChart
        {...{ season, lines, nameOf }}
        round={view.round}
        onRound={(round) => send({ do: 'go-to-round', round })}
      >
        <b>Points after each round</b>
        <span className="quiet">Press a name in the list to add or remove a line</span>
        <span className="controls-status">{goBack && <BackToMine goBack={goBack} />}</span>
      </PointsChart>
    </Shell>
  )
}

/** The latest race, in one sentence. The tour shows its pictures. */
function Featured(props: {
  season: Season
  weekend: Weekend
  isTouring: boolean
  onTourEnd: () => void
}) {
  const { season, weekend, isTouring, onTourEnd } = props
  const files = raceOf(weekend)?.files
  const session: Session | null = files ? use(loadSession(files.session)) : null
  if (!files || session?.kind !== 'race') return null
  const href = `/${season.year}/${weekend.id}/race`
  return (
    <>
      {isTouring && (
        <Welcome
          {...{ season, session, href }}
          replay={files.replay ? loadReplay(files.replay) : null}
          onClose={onTourEnd}
        />
      )}
      <a className="featured" href={href}>
        <span>
          <span className="quiet">
            {season.year === LATEST_YEAR ? 'Latest' : 'Last'} race, {weekendName(weekend)}
          </span>
          <b>{openingOf(session, namesOf(season, session)).title}</b>
        </span>
        <span className="button button-ask">Open the race</span>
      </a>
    </>
  )
}

const raceOf = (weekend: Weekend) => weekend.sessions.find((session) => session.id === 'race')

/** The end of the season, with the best four on the chart. */
function startOf(season: Season): SeasonView {
  const last = season.weekends.at(-1)?.round ?? 1
  return {
    page: 'season',
    year: season.year,
    round: last,
    standings: {
      of: 'drivers',
      names: standingsAfter(season, 'drivers', last)
        .slice(0, 4)
        .map((row) => row.name),
    },
  }
}
