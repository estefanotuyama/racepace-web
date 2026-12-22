import { type ReactNode, useEffect, useState } from 'react'
import { LinkIcon } from '../ui'
import { type Part, useFrame } from './frame'

type Props = {
  /** What the three views are called on a phone. */
  names: Record<Part, string>
  /** What stands at the right of the header, before the link. */
  status?: ReactNode
  /** The list, the picture, the engineer and the timeline. */
  children: ReactNode
}

/** What every page has under its header. */
export function Shell({ names, status, children }: Props) {
  const { part, setPart } = useFrame()
  return (
    <>
      <div className="status">
        {status}
        <CopyLink />
      </div>
      <main>{children}</main>
      <nav className="parts" aria-label="Views">
        {(['picture', 'list', 'engineer'] as const).map((one) => (
          <button key={one} type="button" aria-pressed={part === one} onClick={() => setPart(one)}>
            {names[one]}
          </button>
        ))}
      </nav>
    </>
  )
}

function CopyLink() {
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
      <span className="quiet back-note">The engineer set this view</span>
      <button type="button" className="button button-strong" onClick={goBack}>
        Back to my view
      </button>
    </>
  )
}
