import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import {
  type Replay,
  replaySchema,
  type Season,
  type Session,
  seasonSchema,
  sessionSchema,
} from '@racepace/core/session'

/** Prepared files of real sessions, exactly as the site would read them. */
const read = (name: string) => unzip(new URL(`./${name}.json.gz`, import.meta.url))

export const unzip = (file: URL): unknown => JSON.parse(gunzipSync(readFileSync(file)).toString())

/** Reads each file once. */
function kept<T>(load: (name: string) => T): (name: string) => T {
  const loaded = new Map<string, T>()
  return (name) => {
    const value = loaded.get(name) ?? load(name)
    loaded.set(name, value)
    return value
  }
}

/** `name` is a file name without its ending, such as '2026-abu-dhabi-race'. */
export const sessionFixture = kept((name): Session => sessionSchema.parse(read(`${name}.session`)))
export const replayFixture = kept((name): Replay => replaySchema.parse(read(`${name}.replay`)))
export const seasonFixture = kept((year): Season => seasonSchema.parse(read(year)))
