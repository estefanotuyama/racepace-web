import { type PointerEvent, useState } from 'react'

/** Which step of a chart the pointer is on: a lap, a round, a place on the track. */
export function usePointed(stepAt: (x: number) => number | null) {
  const [step, setStep] = useState<number | null>(null)
  return {
    step,
    handlers: {
      onPointerMove: ({ clientX, currentTarget }: PointerEvent<HTMLElement>) =>
        setStep(stepAt(clientX - currentTarget.getBoundingClientRect().left)),
      onPointerLeave: () => setStep(null),
    },
  }
}
