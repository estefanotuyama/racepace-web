import { type FocusEvent, type PointerEvent, useState } from 'react'

/**
 * Which step of a chart somebody points at: a lap, a round, a place on the track. With the keyboard
 * it is the step the chart is on, so nobody needs a mouse to read a value.
 */
export function usePointed(stepAt: (x: number) => number | null, current: number) {
  const [pointed, setPointed] = useState<number | null>(null)
  const [hasKeyboard, setHasKeyboard] = useState(false)
  const point = (event: PointerEvent<HTMLElement>) =>
    setPointed(stepAt(event.clientX - event.currentTarget.getBoundingClientRect().left))
  return {
    step: pointed ?? (hasKeyboard ? current : null),
    handlers: {
      onPointerMove: point,
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        setHasKeyboard(false)
        point(event)
      },
      onPointerLeave: () => setPointed(null),
      onFocus: (event: FocusEvent) => setHasKeyboard(event.target.matches(':focus-visible')),
      onBlur: () => setHasKeyboard(false),
    },
  }
}
