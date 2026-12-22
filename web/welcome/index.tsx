import { comparePace, isTooClose, ledToTheEndFrom } from '@racepace/core/analysis'
import type { RaceSession, Replay, Season } from '@racepace/core/session'
import { type ReactNode, Suspense, use, useEffect, useMemo, useRef, useState } from 'react'
import { TrackMap } from '../map'
import { createClock } from '../playback'
import { GapPicture } from '../timeline'
import { Catch, coloursOf, namesOf, paceText } from '../ui'
import { rememberWelcome } from './seen'
import './welcome.css'

export { SharedNote } from './SharedNote'
export { wasWelcomed } from './seen'

type Props = {
  season: Season
  /** The latest race, which the pictures show. */
  session: RaceSession
  replay: Promise<Replay> | null
  href: string
  onClose: () => void
}

const STEPS = [
  {
    title: 'Watch a race again',
    text: 'Pick a race and every car moves on the track, from lights to flag.',
  },
  {
    title: 'See who was ahead, and why',
    text: 'The colour shows which driver is in front. Drag along the chart and the cars follow.',
  },
  {
    title: 'Bring a theory',
    text: 'Ask the engineer anything about the race. It tests your idea on the real laps, and says so when the data can’t tell.',
  },
]

/** Three steps, once, on the first visit. "Quick tour" opens them again. */
export function Welcome({ season, session, replay, href, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [at, setAt] = useState(0)
  const step = STEPS[at] ?? STEPS[0]
  const isLast = at === STEPS.length - 1
  useEffect(() => {
    dialog.current?.showModal()
    rememberWelcome()
  }, [])
  // Each step is read out, and the keyboard goes on from its title.
  // biome-ignore lint/correctness/useExhaustiveDependencies: it is the step that moves the focus
  useEffect(() => title.current?.focus(), [at])
  const race = { season, session }
  return (
    <dialog ref={dialog} className="welcome" aria-labelledby="welcome-title" onClose={onClose}>
      <div className="welcome-picture">
        {at === 0 && replay && (
          <Catch instead={() => <p className="quiet">The cars didn’t load</p>}>
            <Suspense fallback={<p className="quiet">Loading the cars</p>}>
              <Cars {...race} replay={replay} />
            </Suspense>
          </Catch>
        )}
        {at === 1 && <Gap {...race} />}
        {at === 2 && <Theory {...race} />}
      </div>
      <div className="welcome-words">
        <h2 ref={title} id="welcome-title" tabIndex={-1}>
          {step?.title}
        </h2>
        <p>{step?.text}</p>
        <div className="welcome-steps">
          <span className="dots" aria-hidden="true">
            {STEPS.map(({ title }, i) => (
              <span key={title} data-on={i === at} />
            ))}
          </span>
          <span className="quiet">
            {at + 1} of {STEPS.length}
          </span>
          <button type="button" className="button" onClick={() => dialog.current?.close()}>
            {isLast ? 'Look around first' : 'Skip'}
          </button>
          {at > 0 && (
            <button type="button" className="button" onClick={() => setAt(at - 1)}>
              Back
            </button>
          )}
          {isLast ? (
            <a className="button button-ask" href={href}>
              Open the latest race
            </a>
          ) : (
            <button type="button" className="button button-ask" onClick={() => setAt(at + 1)}>
              Next
            </button>
          )}
        </div>
      </div>
    </dialog>
  )
}

type RaceProps = { season: Season; session: RaceSession }

/** The first two, and how the page writes and colours them. */
function useFirstTwo({ season, session }: RaceProps) {
  return useMemo(() => {
    const [first, second] = session.result
    if (!first || !second) throw new Error('A race needs two drivers')
    return {
      pair: [first.driver, second.driver] as const,
      nameOf: namesOf(season, session),
      colourOf: coloursOf(season, session),
    }
  }, [season, session])
}

function Cars({ season, session, replay }: RaceProps & { replay: Promise<Replay> }) {
  const look = useFirstTwo({ season, session })
  const [clock] = useState(() => {
    // A few laps in, when the field is still close together.
    const atMs = session.lightsOutMs + 4 * 60_000
    return createClock(atMs, atMs, atMs, 1)
  })
  return <TrackMap {...{ session, clock }} {...look} chosen={look.pair} replay={use(replay)} />
}

function Gap({ season, session }: RaceProps) {
  const look = useFirstTwo({ season, session })
  return (
    <GapPicture
      session={session}
      {...look}
      atLap={ledToTheEndFrom(session) ?? session.lapsPlanned}
    />
  )
}

/** A theory about this race, with the figures that answer it. */
function Theory({ season, session }: RaceProps) {
  const nameOf = useMemo(() => namesOf(season, session), [season, session])
  const [first, second] = session.result
  const said = useMemo((): ReactNode => {
    if (!first || !second) return null
    const inWords = (rules: 'same-tyre'[]) => {
      const pace = comparePace(session, first.driver, second.driver, { laps: null, rules })
      const { by, faster } = pace.outcome.values
      if (by?.is !== 'time') return 'there were too few laps to say'
      if (isTooClose(pace)) return `it was too close to call, ${paceText(by.ms)} a lap apart`
      return `${faster?.is === 'driver' ? nameOf(faster.driver) : ''} was ${paceText(by.ms)} a lap faster`
    }
    return `Over the whole race, ${inWords([])}. On the same tyre, ${inWords(['same-tyre'])}.`
  }, [session, nameOf, first, second])
  return (
    <div className="talk welcome-talk">
      <p className="asked">{first ? nameOf(first.driver) : ''} only won because of the tyres</p>
      <div className="claim">
        <span className="claim-tag" data-tag="measured">
          Measured
        </span>
        <p>{said}</p>
      </div>
    </div>
  )
}
