import type { Choosing } from './useScreen'

/**
 * The compared drivers, while somebody changes them in the list. Pressing one of them lets that
 * driver go, and pressing another takes the free place, or the second one when both are taken. A
 * comparison needs two, so the view stays as it was until both places are taken again.
 */
export function chosenDrivers(
  { left, setLeft }: Choosing,
  compared: readonly string[],
  compare: (first: string, second: string) => void,
) {
  const chosen = left ?? compared
  const press = (driver: string) => {
    const next = chosen.includes(driver)
      ? chosen.filter((other) => other !== driver)
      : [...chosen.slice(0, 1), driver]
    const [first, second] = next
    setLeft(first && second ? null : next)
    if (first && second) compare(first, second)
  }
  return { chosen, press }
}
