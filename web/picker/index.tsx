import type { Season, Weekend } from '@racepace/core/session'
import { type ReactNode, use, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { loadSeason, prepareSession } from '../files'
import { Chevron, namesOf, seasonColours, sessionName, weekendName } from '../ui'
import { YEARS } from '../view'
import './picker.css'

type Files = Weekend['sessions'][number]['files']

/** Somebody who points at a link is likely to press it, so its file is fetched already. */
const prepare = (files: Files) => {
  if (files) prepareSession(files.session)
}

type PickerProps = { season: Season; weekend: Weekend; session: string }

/** The weekend's name, which opens every weekend of every season. */
export function WeekendPicker({ season, weekend, session }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [year, setYear] = useState(season.year)
  // The weekends of one year stay until those of the other are here.
  const [isMoving, startMove] = useTransition()
  useEffect(() => {
    const element = dialog.current
    // A press on the backdrop lands on the dialog itself, and a press on a link leaves.
    const close = ({ target }: MouseEvent) => {
      if (target === element || (target instanceof Element && target.closest('a'))) element?.close()
    }
    element?.addEventListener('click', close)
    return () => element?.removeEventListener('click', close)
  }, [])
  return (
    <>
      <h1 className="weekend-choice">
        <button
          type="button"
          className="button choice"
          onClick={() => {
            setYear(season.year)
            dialog.current?.showModal()
          }}
        >
          {weekendName(weekend)} <Chevron />
        </button>
      </h1>
      <dialog ref={dialog} className="picker" aria-label="Choose a weekend">
        <div className="picker-inside">
          <div className="picker-head">
            <Tabs label="Season" open={year}>
              {YEARS.map((one) => (
                <button
                  key={one}
                  type="button"
                  aria-current={one === year ? true : undefined}
                  onClick={() => startMove(() => setYear(one))}
                >
                  {one}
                </button>
              ))}
            </Tabs>
            <button type="button" className="button" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </div>
          <div className="picker-weekends" data-moving={isMoving}>
            {year === season.year ? (
              <Weekends {...{ season, session }} open={weekend.id} />
            ) : (
              <OtherYear {...{ year, session }} />
            )}
          </div>
        </div>
      </dialog>
    </>
  )
}

function OtherYear({ year, session }: { year: number; session: string }) {
  return <Weekends season={use(loadSeason(`${year}`))} session={session} open={null} />
}

/** Every season, on the page of one. */
export function SeasonTabs({ year }: { year: number }) {
  return (
    <Tabs label="Season" open={year}>
      {YEARS.map((one) => (
        <a key={one} aria-current={one === year ? 'page' : undefined} href={`/${one}`}>
          {one}
        </a>
      ))}
    </Tabs>
  )
}

/** Every weekend of a season, each with who came first, second and third. */
export function Weekends(props: { season: Season; session: string; open: string | null }) {
  const { season, session, open } = props
  const colourOf = useMemo(() => seasonColours(season), [season])
  const nameOf = useMemo(() => namesOf(season), [season])
  return (
    <ul className="weekends">
      {season.weekends.map((weekend) => (
        <li key={weekend.id}>
          <WeekendLink
            {...{ season, weekend, session, colourOf, nameOf }}
            isOpen={weekend.id === open}
          />
        </li>
      ))}
    </ul>
  )
}

/** The same kind of session as the one asked for, or else the race, or else the latest we have. */
export function sessionToOpen(weekend: Weekend, session: string) {
  const here = weekend.sessions.filter(({ files }) => files)
  return (
    here.find(({ id }) => id === session) ?? here.find(({ id }) => id === 'race') ?? here.at(-1)
  )
}

function WeekendLink(props: {
  season: Season
  weekend: Weekend
  session: string
  isOpen: boolean
  colourOf: (name: string) => string
  nameOf: (name: string) => string
}) {
  const { season, weekend, session, isOpen, colourOf, nameOf } = props
  const target = sessionToOpen(weekend, session)
  const day = weekend.sessions.at(-1)?.startsAt
  const inside = (
    <>
      <span className="weekend-when">
        <span>{weekend.round}</span>
        {/* Another kind of session than the one asked for is said before it opens. */}
        {target?.id !== session && <span>{target ? sessionName(target.id) : 'Not available'}</span>}
        <span>{day ? dayText(day) : ''}</span>
      </span>
      <b>{weekendName(weekend)}</b>
      {weekend.podium && (
        <ol className="podium" aria-label="First, second and third">
          {weekend.podium.map((driver) => {
            const team = weekend.drivers.find((row) => row.driver === driver)?.team
            return (
              <li key={driver} title={nameOf(driver)}>
                <span className="podium-team" style={{ background: colourOf(team ?? driver) }} />
                {driver}
              </li>
            )
          })}
        </ol>
      )}
    </>
  )
  return (
    <a
      className={target ? 'weekend' : 'weekend weekend-missing'}
      aria-current={isOpen ? 'page' : undefined}
      href={`/${season.year}/${weekend.id}/${target?.id ?? 'race'}`}
      onPointerEnter={() => prepare(target?.files ?? null)}
    >
      {inside}
    </a>
  )
}

export function SessionTabs({ season, weekend, session }: PickerProps) {
  return (
    <Tabs label="Session" open={`${weekend.id} ${session}`}>
      {weekend.sessions.map(({ id, files }) => (
        <a
          key={id}
          aria-current={id === session ? 'page' : undefined}
          data-missing={!files}
          title={files ? undefined : 'Not available'}
          href={`/${season.year}/${weekend.id}/${id}`}
          onPointerEnter={() => prepare(files)}
        >
          {sessionName(id)}
        </a>
      ))}
    </Tabs>
  )
}

type TabsProps = {
  label: string
  /** Which one is open. */
  open: string | number
  children: ReactNode
}

/** One line of choices. Where there is no room for all of them it scrolls. */
function Tabs({ label, open, children }: TabsProps) {
  const tabs = useRef<HTMLElement>(null)
  // The open one can be out of sight.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another open tab is what moves them
  useEffect(() => {
    const chosen = tabs.current?.querySelector<HTMLElement>('[aria-current]')
    if (chosen) tabs.current?.scrollTo({ left: chosen.offsetLeft - tabs.current.offsetLeft - 24 })
    if (tabs.current) markHidden(tabs.current)
  }, [open])
  return (
    <nav
      ref={tabs}
      className="tab-line"
      aria-label={label}
      onScroll={(event) => markHidden(event.currentTarget)}
    >
      {children}
    </nav>
  )
}

/** A tab that is half out of sight fades, so it looks like more and not like a mistake. */
function markHidden(tabs: HTMLElement) {
  tabs.toggleAttribute('data-before', tabs.scrollLeft > 1)
  tabs.toggleAttribute('data-after', tabs.scrollLeft + tabs.clientWidth < tabs.scrollWidth - 1)
}

/** 6 Sep. Browsers disagree on whether September has three letters or four. */
const dayText = (date: string) =>
  new Date(date)
    .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    .replace('Sept', 'Sep')
