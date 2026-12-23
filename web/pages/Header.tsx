import type { Season, Weekend } from '@racepace/core/session'
import { SeasonMenu, SessionTabs, WeekendPicker } from '../picker'

type Props = {
  season: Season
  weekend: Weekend | undefined
  session: string
  /** The season somebody goes to, which is named before it is here. */
  year: number
  goTo: (address: string) => void
}

/** Where you are, and the way to everywhere else. It stays while the page under it changes. */
export function Header({ season, weekend, session, year, goTo }: Props) {
  return (
    <header>
      <a className="brand" href={`/${season.year}`}>
        RacePace
      </a>
      {weekend ? (
        <>
          <a className="season-link" href={`/${season.year}`}>
            {season.year} <span>season</span>
          </a>
          <WeekendPicker {...{ season, weekend, session }} />
          <SessionTabs {...{ season, weekend, session }} />
        </>
      ) : (
        <>
          <SeasonMenu year={year} onChoose={(one) => goTo(`/${one}`)} />
          <p className="motto quiet">See where a race was won, and argue with it.</p>
        </>
      )}
    </header>
  )
}
