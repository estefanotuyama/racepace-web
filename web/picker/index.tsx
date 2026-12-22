import type { Season, Weekend } from '@racepace/core/session'
import { useEffect, useMemo, useRef } from 'react'
import { prepareSession } from '../files'
import { Chevron, namesOf, seasonColours, sessionName, weekendName } from '../ui'
import './picker.css'

type Files = Weekend['sessions'][number]['files']

/** Somebody who points at a link is likely to press it, so its file is fetched already. */
const prepare = (files: Files) => {
  if (files) prepareSession(files.session)
}

type PickerProps = { season: Season; weekend: Weekend; session: string }

/** The weekend's name, which opens every weekend of the season. */
export function WeekendPicker({ season, weekend, session }: PickerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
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
        <button type="button" className="button choice" onClick={() => dialog.current?.showModal()}>
          {weekendName(weekend)} <Chevron />
        </button>
      </h1>
      <dialog ref={dialog} className="picker" aria-label="Choose a weekend">
        <div className="picker-inside">
          <p className="picker-head">
            <b>{season.year}</b>
            <button type="button" className="button" onClick={() => dialog.current?.close()}>
              Close
            </button>
          </p>
          <Weekends {...{ season, session }} open={weekend.id} />
        </div>
      </dialog>
    </>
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

/** Opens the same kind of session as the one on screen, or else the race. */
function WeekendLink(props: {
  season: Season
  weekend: Weekend
  session: string
  isOpen: boolean
  colourOf: (name: string) => string
  nameOf: (name: string) => string
}) {
  const { season, weekend, session, isOpen, colourOf, nameOf } = props
  const here = weekend.sessions.filter(({ files }) => files)
  const target =
    here.find(({ id }) => id === session) ?? here.find(({ id }) => id === 'race') ?? here.at(-1)
  const day = weekend.sessions.at(-1)?.startsAt
  const inside = (
    <>
      <span className="weekend-when">
        <span>{weekend.round}</span>
        {/* Another kind of session than the one asked for is said before it opens. */}
        {target && target.id !== session && <span>{sessionName(target.id)}</span>}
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
  if (!target) {
    return (
      <span className="weekend weekend-missing" title="Not here yet">
        {inside}
      </span>
    )
  }
  return (
    <a
      className="weekend"
      aria-current={isOpen ? 'page' : undefined}
      href={`/${season.year}/${weekend.id}/${target.id}`}
      onPointerEnter={() => prepare(target.files)}
    >
      {inside}
    </a>
  )
}

export function SessionTabs({ season, weekend, session }: PickerProps) {
  const tabs = useRef<HTMLElement>(null)
  // On a phone the tabs scroll, and the open one can be outside.
  // biome-ignore lint/correctness/useExhaustiveDependencies: another open tab is what moves them
  useEffect(() => {
    const open = tabs.current?.querySelector<HTMLElement>('[aria-current]')
    if (open) tabs.current?.scrollTo({ left: open.offsetLeft - tabs.current.offsetLeft - 24 })
    if (tabs.current) markHidden(tabs.current)
  }, [weekend, session])
  return (
    <nav
      ref={tabs}
      className="sessions"
      aria-label="Session"
      onScroll={(event) => markHidden(event.currentTarget)}
    >
      {weekend.sessions.map(({ id, files }) =>
        files ? (
          <a
            key={id}
            aria-current={id === session ? 'page' : undefined}
            href={`/${season.year}/${weekend.id}/${id}`}
            onPointerEnter={() => prepare(files)}
          >
            {sessionName(id)}
          </a>
        ) : (
          <span key={id} title="Not here yet">
            {sessionName(id)}
          </span>
        ),
      )}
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
