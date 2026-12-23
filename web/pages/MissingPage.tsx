import type { Season, Weekend } from '@racepace/core/session'
import { sessionToOpen } from '../picker'
import { sessionName } from '../ui'

type Props = { season: Season; weekend: Weekend; session: string }

/** Why a session is not shown, and one of the same weekend that is. */
export function MissingPage({ season, weekend, session }: Props) {
  const other = sessionToOpen(weekend, session)
  return (
    <div className="whole-page">
      <h1>This session isn’t available</h1>
      <p>
        RacePace only shows a session when its data is complete and agrees with the official
        results. We couldn’t confirm that for this one.
      </p>
      <div className="whole-page-ways">
        {other && (
          <a className="button button-ask" href={`/${season.year}/${weekend.id}/${other.id}`}>
            Open {other.id === 'race' ? 'the race' : sessionName(other.id)}
          </a>
        )}
        <a className="button" href={`/${season.year}`}>
          See the {season.year} season
        </a>
      </div>
    </div>
  )
}
