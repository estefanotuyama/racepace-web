import type { Season, Weekend } from '@racepace/core/session'
import { SessionTabs, WeekendPicker } from '../picker'

type Props = {
  season: Season
  weekend: Weekend | undefined
  session: string
}

/** Where you are, and the way to everywhere else. It stays while the page under it changes. */
export function Header({ season, weekend, session }: Props) {
  const { year } = season
  return (
    <header>
      <a className="brand" href={`/${year}`}>
        RacePace
      </a>
      {weekend ? (
        <>
          <a className="season-link" href={`/${year}`}>
            {year} <span>season</span>
          </a>
          <WeekendPicker {...{ season, weekend, session }} />
          <SessionTabs {...{ season, weekend, session }} />
        </>
      ) : (
        <>
          <span className="season-link">
            {year} <span>season</span>
          </span>
          <p className="motto quiet">See where a race was won, and argue with it.</p>
        </>
      )}
    </header>
  )
}
