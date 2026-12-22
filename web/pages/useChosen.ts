import { useState } from 'react'

/**
 * The compared drivers, while somebody changes them in the list. Pressing one of them lets that
 * driver go, and pressing another takes the free place, or the second one when both are taken. A
 * comparison needs two, so the view stays as it was until both places are taken again.
 */
export function useChosen(
  compared: readonly string[],
  compare: (first: string, second: string) => void,
) {
  // Whatever else changes the comparison, such as the engineer, ends the choosing.
  const key = compared.join()
  const [left, setLeft] = useState<{ drivers: readonly string[]; of: string } | null>(null)
  const chosen = left?.of === key ? left.drivers : compared
  const press = (driver: string) => {
    const next = chosen.includes(driver)
      ? chosen.filter((other) => other !== driver)
      : [...chosen.slice(0, 1), driver]
    const [first, second] = next
    setLeft(first && second ? null : { drivers: next, of: key })
    if (first && second) compare(first, second)
  }
  return { chosen, press }
}
