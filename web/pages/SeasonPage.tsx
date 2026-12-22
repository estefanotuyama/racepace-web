import { standingsAfter } from '@racepace/core/analysis'
import type { Season, Session, Weekend } from '@racepace/core/session'
import type { View } from '@racepace/core/view'
import { Suspense, use, useCallback, useMemo, useState } from 'react'
import { EngineerPanel, openingOf, seasonOpening } from '../engineer'
import { loadReplay, loadSession } from '../files'
import { WeekendLink } from '../picker'
import { SeasonList } from '../standings'
import { PointsChart } from '../timeline'
import { Catch, namesOf, seasonColours, weekendName } from '../ui'
import { seasonAddress, seasonViewIn } from '../view'
import { Welcome, wasWelcomed } from '../welcome'
import { BackToMine, Brand, CopyLink, Shell } from './Shell'
import { useScreen } from './useScreen'

type SeasonView = Extract<View, { page: 'season' }>

export function SeasonPage({ season }: { season: Season }) {
  const nameOf = useMemo(() => namesOf(season), [season])
  const colourOf = useMemo(() => seasonColours(season), [season])
  const opening = useMemo(() => seasonOpening(season, nameOf), [season, nameOf])
  const start = useMemo(() => startOf(season), [season])
  const { view, part, setPart, send, goBack, engineer } = useScreen<SeasonView>({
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
      {...{ part, setPart }}
      names={{ picture: 'Season', list: 'Standings', engineer: 'Engineer' }}
      header={
        <>
          <Brand year={season.year} />
          <p className="motto quiet">See where a race was won, and argue with it.</p>
          <span className="header-right">
            <button type="button" className="button button-tour" onClick={() => setIsTouring(true)}>
              Quick tour
            </button>
            <CopyLink />
          </span>
        </>
      }
      timeline={
        <PointsChart
          {...{ season, lines, nameOf }}
          round={view.round}
          onRound={(round) => send({ do: 'go-to-round', round })}
        >
          {lines.map(({ name, colour }) => (
            <span key={name} className="legend">
              <span className="swatch" style={{ background: colour }} />
              {nameOf(name)}
            </span>
          ))}
          <span className="controls-status">
            {goBack ? (
              <BackToMine goBack={goBack} />
            ) : (
              <span className="quiet">Points after each round</span>
            )}
          </span>
        </PointsChart>
      }
    >
      <SeasonList {...{ season, view, colourOf, nameOf, send }} />
      <section className="stage season-stage" aria-label="Weekends">
        {latest && (
          <Catch instead={() => <p className="featured quiet">The latest race didn’t load</p>}>
            <Suspense fallback={<p className="featured quiet">Loading the latest race</p>}>
              <Featured
                {...{ season, isTouring }}
                weekend={latest}
                onTourEnd={() => setIsTouring(false)}
              />
            </Suspense>
          </Catch>
        )}
        <ul className="weekends">
          {season.weekends.map((weekend) => (
            <li key={weekend.id}>
              <WeekendLink {...{ season, weekend }} isOpen={false} />
            </li>
          ))}
        </ul>
      </section>
      <EngineerPanel {...{ opening, nameOf }} {...engineer} hint="Ask about this season" />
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
        <span className="quiet">Latest race, {weekendName(weekend.name)}</span>
        <b>{openingOf(session, namesOf(season, session)).title}</b>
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
