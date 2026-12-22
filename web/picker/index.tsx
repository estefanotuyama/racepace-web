import type { Season, Weekend } from '@racepace/core/session'
import { useEffect, useRef } from 'react'
import { Chevron, sessionName, weekendName } from '../ui'
import './picker.css'

/** The weekend's name, which opens every weekend of the season. */
export function WeekendPicker({ season, weekend }: { season: Season; weekend: Weekend }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current
    // A press on the backdrop lands on the dialog itself, not on what is in it.
    const close = (event: MouseEvent) => event.target === element && element?.close()
    element?.addEventListener('click', close)
    return () => element?.removeEventListener('click', close)
  }, [])
  return (
    <>
      <h1 className="weekend-choice">
        <button type="button" className="button choice" onClick={() => dialog.current?.showModal()}>
          {weekendName(weekend.name)} <Chevron />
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
          <ul className="weekends">
            {season.weekends.map((one) => (
              <li key={one.id}>
                <WeekendLink season={season} weekend={one} isOpen={one.id === weekend.id} />
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  )
}

/** Opens the race of a weekend, or whatever else of it is here. */
export function WeekendLink(props: { season: Season; weekend: Weekend; isOpen: boolean }) {
  const { season, weekend, isOpen } = props
  const here = weekend.sessions.filter((session) => session.files)
  const target = here.find((session) => session.id === 'race') ?? here.at(-1)
  const day = weekend.sessions.at(-1)?.startsAt
  const inside = (
    <>
      <span className="weekend-when">
        <span>{weekend.round}</span>
        <span>{day ? dayText(day) : ''}</span>
      </span>
      <b>{weekendName(weekend.name)}</b>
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
    >
      {inside}
    </a>
  )
}

export function SessionTabs(props: { season: Season; weekend: Weekend; session: string }) {
  const { season, weekend, session } = props
  const tabs = useRef<HTMLElement>(null)
  // On a phone the tabs scroll, and the open one can be outside.
  useEffect(() => {
    const open = tabs.current?.querySelector<HTMLElement>('[aria-current]')
    if (open) tabs.current?.scrollTo({ left: open.offsetLeft - tabs.current.offsetLeft })
  }, [])
  return (
    <nav ref={tabs} className="sessions" aria-label="Session">
      {weekend.sessions.map(({ id, files }) =>
        files ? (
          <a
            key={id}
            aria-current={id === session ? 'page' : undefined}
            href={`/${season.year}/${weekend.id}/${id}`}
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

const dayText = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
