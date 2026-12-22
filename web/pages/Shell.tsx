import { type ReactNode, useEffect, useState } from 'react'
import { LinkIcon } from '../ui'
import type { Part } from './useScreen'

type Props = {
  part: Part
  setPart: (part: Part) => void
  /** What the three views are called on a phone. */
  names: Record<Part, string>
  header: ReactNode
  /** The list, the picture and the engineer, in this order. */
  children: ReactNode
  timeline: ReactNode
}

/** The one layout every page has: list, picture, engineer, and the timeline under them. */
export function Shell({ part, setPart, names, header, children, timeline }: Props) {
  return (
    <div className="page" data-part={part}>
      <header>{header}</header>
      <main>{children}</main>
      {timeline}
      <nav className="parts" aria-label="Views">
        {(['picture', 'list', 'engineer'] as const).map((one) => (
          <button key={one} type="button" aria-pressed={part === one} onClick={() => setPart(one)}>
            {names[one]}
          </button>
        ))}
      </nav>
    </div>
  )
}

export function Brand({ year }: { year: number }) {
  return (
    <>
      <a className="brand" href={`/${year}`}>
        RacePace
      </a>
      <a className="season-link" href={`/${year}`}>
        {year} <span>season</span>
      </a>
    </>
  )
}

export function CopyLink() {
  const [isCopied, setIsCopied] = useState(false)
  useEffect(() => {
    if (!isCopied) return
    const timer = setTimeout(() => setIsCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [isCopied])
  return (
    <button
      type="button"
      className="button button-link"
      onClick={async () => {
        await navigator.clipboard.writeText(window.location.href)
        setIsCopied(true)
      }}
    >
      <LinkIcon />
      <span aria-live="polite">{isCopied ? 'Copied' : 'Copy link'}</span>
    </button>
  )
}

/** While the engineer's view is on screen, the way back to your own. */
export function BackToMine({ goBack }: { goBack: () => void }) {
  return (
    <>
      <span className="quiet">The engineer set this view</span>
      <button type="button" className="button button-strong" onClick={goBack}>
        Back to my view
      </button>
    </>
  )
}
