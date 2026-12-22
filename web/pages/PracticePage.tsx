import { type SteadyRun, steadyRuns } from '@racepace/core/analysis'
import type { PracticeSession, Season, Weekend } from '@racepace/core/session'
import { useCallback, useMemo, useState } from 'react'
import { EngineerPanel, practiceOpening } from '../engineer'
import { SessionTabs, WeekendPicker } from '../picker'
import { type Run, RunsChart } from '../timeline'
import { coloursOf, lapTimeText, namesOf, sessionName, Tyre } from '../ui'
import { type PracticeView, practiceAddress, practiceViewIn } from '../view'
import { BackToMine, Brand, CopyLink, Shell } from './Shell'
import { useScreen } from './useScreen'

type Props = { season: Season; weekend: Weekend; session: PracticeSession }

export function PracticePage({ season, weekend, session }: Props) {
  const nameOf = useMemo(() => namesOf(session), [session])
  const colourOf = useMemo(() => coloursOf(season, session), [season, session])
  const opening = useMemo(() => practiceOpening(session, nameOf), [session, nameOf])
  const found = useMemo(() => steadyRuns(session, null), [session])
  const start = useMemo(() => startOf(session, found), [session, found])
  const { view, part, setPart, send, goBack, engineer } = useScreen<PracticeView>({
    first: () => practiceViewIn(window.location.search, start, session),
    addressOf: useCallback((next: PracticeView) => practiceAddress(next, start), [start]),
  })
  const [list, setList] = useState<'runs' | 'laps'>('runs')
  const runs = found.map(
    (run): Run => ({
      ...run,
      colour: colourOf(run.driver),
      isDashed: view.drivers
        .slice(0, Math.max(0, view.drivers.indexOf(run.driver)))
        .some((other) => colourOf(other) === colourOf(run.driver)),
      isChosen: view.drivers.includes(run.driver),
    }),
  )
  const toggle = (driver: string) =>
    send({
      do: 'show-runs',
      drivers: view.drivers.includes(driver)
        ? view.drivers.filter((other) => other !== driver)
        : [...view.drivers, driver],
    })
  const rows =
    list === 'runs'
      ? runs.map((run) => ({
          key: `${run.driver}${run.laps[0]?.lap}`,
          driver: run.driver,
          note: (
            <>
              <Tyre tyre={run.tyre} /> {run.laps.length} laps
            </>
          ),
          value: lapTimeText(run.medianMs),
        }))
      : session.result.map(({ driver, bestMs }) => ({
          key: driver,
          driver,
          note: null,
          value: bestMs === null ? 'No time' : lapTimeText(bestMs),
        }))
  return (
    <Shell
      {...{ part, setPart }}
      names={{ picture: 'Long runs', list: 'Times', engineer: 'Engineer' }}
      header={
        <>
          <Brand year={season.year} />
          <WeekendPicker {...{ season, weekend }} />
          <SessionTabs {...{ season, weekend }} session={session.session} />
          <span className="header-right">
            <CopyLink />
          </span>
        </>
      }
      timeline={<BestLaps {...{ session, colourOf }} />}
    >
      <section className="standings" aria-label="Times">
        <div className="tabs">
          <button type="button" aria-pressed={list === 'runs'} onClick={() => setList('runs')}>
            Long runs
          </button>
          <button type="button" aria-pressed={list === 'laps'} onClick={() => setList('laps')}>
            Best laps
          </button>
        </div>
        {list === 'runs' && (
          <p className="list-note">
            {runs.length ? 'Typical lap of each long run' : 'No long runs in this session'}
          </p>
        )}
        <ol>
          {rows.map(({ key, driver, note, value }, i) => (
            <li key={key}>
              <button
                type="button"
                className="row"
                aria-pressed={view.drivers.includes(driver)}
                onClick={() => toggle(driver)}
              >
                <span className="row-place">{i + 1}</span>
                <span className="row-team" style={{ background: colourOf(driver) }} />
                <span className="row-code">{driver}</span>
                <span className="row-name">{nameOf(driver)}</span>
                {note && <span className="row-note row-run">{note}</span>}
                <span className="row-value">{value}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
      <section className="stage" aria-label="Long runs">
        {runs.length ? (
          <>
            <p className="stage-head">
              <b>Long runs, lap by lap</b>
              <span className="quiet">Faster is higher</span>
              {goBack && (
                <span className="controls-status">
                  <BackToMine goBack={goBack} />
                </span>
              )}
            </p>
            <RunsChart runs={runs} />
          </>
        ) : (
          <p className="stage-note">
            Nobody drove enough steady laps in a row to call it a long run.
          </p>
        )}
      </section>
      <EngineerPanel
        {...{ opening, nameOf }}
        {...engineer}
        hint={`Ask about ${sessionName(session.session)}`}
      />
    </Shell>
  )
}

/** The best single laps, under the chart. */
function BestLaps(props: { session: PracticeSession; colourOf: (driver: string) => string }) {
  const { session, colourOf } = props
  const best = session.result.filter((row) => row.bestMs !== null).slice(0, 10)
  const fastestMs = best[0]?.bestMs ?? 0
  return (
    <section className="timeline" aria-label="Best single laps">
      <b>Best single laps</b>
      <ol className="best-laps">
        {best.map(({ driver, bestMs }, i) => (
          <li key={driver} style={{ borderTopColor: colourOf(driver) }}>
            <span className="quiet">{i + 1}</span> <b>{driver}</b>
            <span>
              {i === 0
                ? lapTimeText(fastestMs)
                : `+${(((bestMs ?? 0) - fastestMs) / 1000).toFixed(3)}`}
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

/** The four best long runs are drawn in colour. */
function startOf(session: PracticeSession, runs: readonly SteadyRun[]): PracticeView {
  return {
    page: 'practice',
    year: session.year,
    weekend: session.weekend,
    session: session.session,
    drivers: [...new Set(runs.map((run) => run.driver))].slice(0, 4),
  }
}
