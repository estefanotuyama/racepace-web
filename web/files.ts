import {
  type Replay,
  replaySchema,
  type Season,
  type Session,
  seasonSchema,
  sessionSchema,
} from '@racepace/core/session'

/** The page asked for something we have no file for. */
export class NotHere extends Error {}

/**
 * Prepared files never change, so each is fetched once and kept. A failure is kept too: React asks
 * again on every draw, and would otherwise fetch without end.
 */
function kept<T>(load: (path: string) => Promise<T>): (path: string) => Promise<T> {
  const loading = new Map<string, Promise<T>>()
  return (path) => {
    const known = loading.get(path)
    if (known) return known
    const file = load(path)
    loading.set(path, file)
    return file
  }
}

const read = async (path: string): Promise<unknown> => {
  const response = await fetch(`/files/${path}`)
  if (response.status === 404) throw new NotHere(path)
  if (!response.ok) throw new Error(`${path} answered ${response.status}`)
  return response.json()
}

export const loadSeason = kept(
  async (year): Promise<Season> => seasonSchema.parse(await read(`${year}.json`)),
)
export const loadSession = kept(
  async (path): Promise<Session> => sessionSchema.parse(await read(path)),
)
export const loadReplay = kept(
  async (path): Promise<Replay> => replaySchema.parse(await read(path)),
)

/** Fetches a session somebody is about to open. If that fails, the page says so when it is opened. */
export const prepareSession = (path: string): void => void loadSession(path).catch(() => {})
