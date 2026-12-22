import { createContext, useContext, useState } from 'react'
import { useMedia } from '../ui'

export type Part = 'picture' | 'list' | 'engineer'

/** What is folded away. It stays the same from one session to the next. */
export type Frame = {
  /** The one view a phone shows. */
  part: Part
  setPart: (part: Part) => void
  /** Whether the engineer has a panel, or only a headline over the picture. */
  isEngineerOpen: boolean
  setEngineerOpen: (isOpen: boolean) => void
}

export const FrameContext = createContext<Frame | null>(null)

export function useFrame(): Frame {
  const frame = useContext(FrameContext)
  if (!frame) throw new Error('This part of the page needs a frame around it')
  return frame
}

/** With enough room the engineer is open from the start. With less, it opens over the picture. */
export function useNewFrame(): Frame {
  const [part, setPart] = useState<Part>('picture')
  const isWide = useMedia('(min-width: 1100px)')
  const [chosen, setChosen] = useState<{ isWide: boolean; isOpen: boolean } | null>(null)
  return {
    part,
    setPart,
    isEngineerOpen: chosen?.isWide === isWide ? chosen.isOpen : isWide,
    setEngineerOpen: (isOpen) => setChosen({ isWide, isOpen }),
  }
}
