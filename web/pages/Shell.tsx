import type { ReactNode } from 'react'
import { type Part, useFrame } from './frame'

type Props = {
  /** What the three views are called on a phone. */
  names: Record<Part, string>
  /** What stands at the right of the header. */
  status?: ReactNode
  /** The list, the picture, the engineer and the timeline. */
  children: ReactNode
}

/** What every page has under its header. */
export function Shell({ names, status, children }: Props) {
  const { part, setPart } = useFrame()
  return (
    <>
      <div className="status">{status}</div>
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
