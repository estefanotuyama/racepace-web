import { useState } from 'react'
import { Cross } from '../ui'
import { rememberWelcome, wasWelcomed } from './seen'

/** Somebody's first visit through a shared link is not interrupted, only offered the tour. */
export function SharedNote({ year }: { year: number }) {
  const [isOpen, setIsOpen] = useState(() => !wasWelcomed())
  if (!isOpen) return null
  return (
    <p className="shared-note">
      <a href={`/${year}`}>New here? Take the quick tour</a>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          rememberWelcome()
          setIsOpen(false)
        }}
      >
        <Cross />
      </button>
    </p>
  )
}
