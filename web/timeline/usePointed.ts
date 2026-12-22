import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from 'react'

/**
 * Which step of a chart somebody points at: a lap, a round, a place on the track. With the keyboard
 * it is the step the chart is on, so nobody needs a mouse to read a value.
 */
export function usePointed(stepAt: (x: number) => number | null, current: number) {
  const [pointed, setPointed] = useState<number | null>(null)
  const [hasKeyboard, setHasKeyboard] = useState(false)
  const chart = useRef<HTMLElement>(null)
  // A finger that lets go is not done reading, so the values stay until the next press elsewhere.
  useEffect(() => {
    if (pointed === null) return
    const leave = ({ target }: Event) => {
      if (target instanceof Node && !chart.current?.contains(target)) setPointed(null)
    }
    window.addEventListener('pointerdown', leave)
    return () => window.removeEventListener('pointerdown', leave)
  }, [pointed])
  const point = (event: PointerEvent<HTMLElement>) => {
    chart.current = event.currentTarget
    setPointed(stepAt(event.clientX - event.currentTarget.getBoundingClientRect().left))
  }
  return {
    step: pointed ?? (hasKeyboard ? current : null),
    handlers: {
      onPointerMove: point,
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        setHasKeyboard(false)
        point(event)
      },
      onPointerLeave: (event: PointerEvent) => {
        if (event.pointerType !== 'touch') setPointed(null)
      },
      // Whoever turns from the mouse to the keyboard reads what the keyboard moves.
      onKeyDown: (event: KeyboardEvent) => {
        if (event.key === 'Tab') return
        setPointed(null)
        setHasKeyboard(true)
      },
      onFocus: (event: FocusEvent) => setHasKeyboard(event.target.matches(':focus-visible')),
      onBlur: () => setHasKeyboard(false),
    },
  }
}
