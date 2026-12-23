import {
  type MouseEvent,
  useCallback,
  useEffect,
  useOptimistic,
  useState,
  useTransition,
} from 'react'
import { type Place, placeIn } from './address'

/** One opening of a page. The number tells two visits to the same address apart. */
type Visit = { place: Place; id: number }

/**
 * Where the visitor is. A link inside the site swaps the page without loading it again, and the old
 * page stays on screen until the new one is ready.
 */
export function usePlace() {
  const [visit, setVisit] = useState<Visit>(() => ({ place: here(), id: 0 }))
  const [isMoving, startMove] = useTransition()
  // What the header shows at once, while the page under it is still on its way.
  const [heading, setHeading] = useOptimistic(visit.place)
  const move = useCallback(
    () =>
      startMove(() => {
        const place = here()
        setHeading(place)
        setVisit(({ id }) => ({ place, id: id + 1 }))
      }),
    [setHeading],
  )
  useEffect(() => {
    window.addEventListener('popstate', move)
    return () => window.removeEventListener('popstate', move)
  }, [move])

  const goTo = (address: string) => {
    window.history.pushState(null, '', address)
    move()
  }
  const follow = (event: MouseEvent) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null
    const isPlain =
      event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    if (!link || !isPlain || link.origin !== window.location.origin || link.target) return
    event.preventDefault()
    goTo(link.href)
  }
  return { visit, heading, isMoving, follow, goTo }
}

const here = () => placeIn(window.location.pathname)
