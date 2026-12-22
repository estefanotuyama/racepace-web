import { type RefObject, useCallback, useLayoutEffect, useRef, useState } from 'react'

/**
 * Puts a new question at the top, so its answer grows below it and is read from its beginning.
 * Nothing scrolls by itself after that.
 */
export function useFollow(newest: number | undefined): {
  scroller: RefObject<HTMLDivElement | null>
  words: RefObject<HTMLDivElement | null>
  isBehind: boolean
  toLatest: () => void
} {
  const scroller = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLDivElement>(null)
  const [isBehind, setIsBehind] = useState(false)

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new question is what moves it
  useLayoutEffect(() => {
    const [box, exchange] = [scroller.current, words.current?.lastElementChild]
    if (!box || !exchange) return
    box.scrollTop += exchange.getBoundingClientRect().top - box.getBoundingClientRect().top
  }, [newest])

  useLayoutEffect(() => {
    const [box, inside] = [scroller.current, words.current]
    if (!box || !inside) return
    const look = () => setIsBehind(box.scrollHeight - box.clientHeight - box.scrollTop > 8)
    const resized = new ResizeObserver(look)
    box.addEventListener('scroll', look, { passive: true })
    resized.observe(box)
    resized.observe(inside)
    return () => {
      box.removeEventListener('scroll', look)
      resized.disconnect()
    }
  }, [])

  const toLatest = useCallback(() => {
    const box = scroller.current
    if (box) box.scrollTop = box.scrollHeight
  }, [])
  return { scroller, words, isBehind, toLatest }
}
