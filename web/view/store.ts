import { applyCommand, type Command, type View } from '@racepace/core/view'
import { useSyncExternalStore } from 'react'

/** The one place the view lives. Buttons and the engineer change it with the same commands. */
export type ViewStore<V extends View> = {
  get(): V
  send(command: Command): void
  /** The engineer's view replaces yours, and yours is kept until you go back or change something. */
  showEngineers(view: V): void
  /** Your own view, while the engineer's is on screen. */
  yours(): V | null
  subscribe(listener: () => void): () => void
}

export function createViewStore<V extends View>(start: V): ViewStore<V> {
  let view = start
  let yours: V | null = null
  const listeners = new Set<() => void>()
  const change = (next: V, before: V | null) => {
    view = next
    yours = before
    for (const listener of listeners) listener()
  }
  const isSamePage = (next: View): next is V => next.page === start.page
  return {
    get: () => view,
    yours: () => yours,
    send(command) {
      const next = applyCommand(view, command)
      if (!next || !isSamePage(next)) throw new Error(`${command.do} does not work on this page`)
      change(next, null)
    },
    showEngineers: (next) => change(next, yours ?? view),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export const useView = <V extends View>(store: ViewStore<V>): V =>
  useSyncExternalStore(store.subscribe, store.get)

export const useYours = <V extends View>(store: ViewStore<V>): V | null =>
  useSyncExternalStore(store.subscribe, store.yours)
