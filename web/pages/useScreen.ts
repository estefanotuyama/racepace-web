import type { Command, View } from '@racepace/core/view'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createViewStore, useView, useYours } from '../view'
import { useFrame } from './frame'

type Options<V extends View> = {
  /** The view the address asked for, or the one the page opens with. */
  first: () => V
  addressOf: (view: V) => string
  /** What changes without a command, such as the lap the replay has reached. */
  moving?: Partial<V>
  /** What else a command does, such as moving the replay. */
  onCommand?: (command: Command) => void
  /** The same for a whole view that is shown at once. */
  onShown?: (view: V) => void
}

/** The drivers left while somebody takes one out of a comparison. Null when nobody is choosing. */
export type Choosing = {
  left: readonly string[] | null
  setLeft: (left: readonly string[] | null) => void
}

/** What every page has: a view that buttons and the engineer change, mirrored in the address. */
export function useScreen<V extends View>({
  first,
  addressOf,
  moving,
  onCommand,
  onShown,
}: Options<V>) {
  const [store] = useState(() => createViewStore(first()))
  const { setPart, isEngineerOpen, setEngineerOpen } = useFrame()
  const view = useView(store)
  const yours = useYours(store)
  // The engineer moves the screen only until the visitor touches it.
  const mayMove = useRef(false)
  const [left, setLeft] = useState<Choosing['left']>(null)

  // The address always describes what is on screen, so reload, back and share just work. It waits
  // for the screen to rest, because browsers limit how often it may change.
  const shown: V = { ...view, ...moving }
  // Answers take seconds, so what is on screen then is read then.
  const onScreen = useRef(shown)
  useEffect(() => {
    onScreen.current = shown
  })
  const address = addressOf(shown)
  // While the next page is on its way, the address is already the next one's.
  const path = useRef(window.location.pathname)
  useEffect(() => {
    const timer = setTimeout(() => {
      if (window.location.pathname !== path.current) return
      window.history.replaceState(null, '', address)
      path.current = window.location.pathname
    }, 300)
    return () => clearTimeout(timer)
  }, [address])

  const send = useCallback(
    (command: Command) => {
      mayMove.current = false
      store.send(command)
      onCommand?.(command)
    },
    [store, onCommand],
  )
  const show = (next: View) => {
    if (next.page !== view.page) return
    // What is shown is a whole comparison, so it ends the choosing of another.
    setLeft(null)
    if (isOnScreen(next, onScreen.current)) {
      // The replay can still be anywhere inside the lap that is wanted.
      if (next.page === 'race' && next.atLap !== null) onShown?.(next as V)
      return
    }
    // Your own view is kept the way it was on screen.
    if (!store.yours()) store.send({ do: 'restore', view: onScreen.current })
    store.showEngineers(next as V)
    onShown?.(next as V)
  }
  return {
    view,
    send,
    choosing: {
      left,
      setLeft: (drivers) => {
        mayMove.current = false
        setLeft(drivers)
      },
    } satisfies Choosing,
    goBack: yours
      ? () => {
          send({ do: 'restore', view: yours })
          onShown?.(yours)
        }
      : null,
    engineer: {
      isOpen: isEngineerOpen,
      setOpen: setEngineerOpen,
      readView: () => onScreen.current,
      onAsk: () => {
        mayMove.current = true
      },
      onView: (next: View) => {
        if (mayMove.current) show(next)
      },
      onShow: (next: View) => {
        show(next)
        setPart('picture')
      },
    },
  }
}

/** A view without a lap leaves the replay where it is. */
function isOnScreen(next: View, now: View): boolean {
  const wanted =
    next.page === 'race' && now.page === 'race'
      ? { ...now, ...next, atLap: next.atLap ?? now.atLap }
      : next
  return Object.entries(wanted).every(
    ([key, value]) => JSON.stringify(value) === JSON.stringify(now[key as keyof View]),
  )
}
