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

/** Prepared files never change, so each is fetched once and kept. */
function kept<T>(load: (path: string) => Promise<T>): (path: string) => Promise<T> {
  const loading = new Map<string, Promise<T>>()
  return (path) => {
    const known = loading.get(path)
    if (known) return known
    const file = load(path)
    loading.set(path, file)
    // A file that failed may work the next time somebody asks for it.
    file.catch(() => loading.delete(path))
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
