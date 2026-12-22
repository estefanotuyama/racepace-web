import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

/** Keeps the newest words in sight, unless the reader scrolled up to read something else. */
export function useFollow(): {
  scroller: RefObject<HTMLDivElement | null>
  words: RefObject<HTMLDivElement | null>
  isBehind: boolean
  toLatest: () => void
} {
  const scroller = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const isFollowing = useRef(true)
  const lastTop = useRef(0)
  const [isBehind, setIsBehind] = useState(false)

  const toLatest = useCallback(() => {
    isFollowing.current = true
    const box = scroller.current
    if (!box) return
    box.scrollTop = box.scrollHeight
    lastTop.current = box.scrollTop
  }, [])

  useEffect(() => {
    const [box, inside] = [scroller.current, words.current]
    if (!box || !inside) return
    const onScroll = () => {
      const left = box.scrollHeight - box.clientHeight - box.scrollTop
      if (left < 2) isFollowing.current = true
      // Only the reader scrolls up. What the page does itself is already in lastTop.
      else if (box.scrollTop < lastTop.current) isFollowing.current = false
      lastTop.current = box.scrollTop
      setIsBehind(left >= 2 && !isFollowing.current)
    }
    const grown = new ResizeObserver(() => {
      if (isFollowing.current) toLatest()
    })
    box.addEventListener('scroll', onScroll, { passive: true })
    grown.observe(box)
    grown.observe(inside)
    return () => {
      box.removeEventListener('scroll', onScroll)
      grown.disconnect()
    }
  }, [toLatest])
  return { scroller, words, isBehind, toLatest }
}
