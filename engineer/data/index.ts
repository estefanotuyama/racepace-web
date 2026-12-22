import { replaySchema, seasonSchema, sessionSchema } from '@racepace/core/session'
import type { View } from '@racepace/core/view'
import type { Env } from '../settings'
import type { Data } from '../tools'

const NAME = /^\d{4}(\.json|(\/[a-z0-9-]+){2}\/(session|replay)\.[a-f0-9]{12}\.json)$/
const YEAR_S = 365 * 24 * 60 * 60

/** Hands a prepared file to the page. Nothing else in the storage can be asked for. */
export async function serveFile(name: string, env: Env): Promise<Response> {
  const file = NAME.test(name) ? await env.FILES.get(name) : null
  if (!file) return Response.json({ error: 'not_found' }, { status: 404 })
  // A corrected session gets a new name, so its file never changes. A season keeps its name.
  const isForever = name.includes('/')
  return new Response(file.body, {
    headers: {
      'content-type': 'application/json',
      'cache-control': isForever ? `public, max-age=${YEAR_S}, immutable` : 'public, max-age=300',
    },
  })
}

/** The files behind the page a question was asked on. Null when we have no such page. */
export async function loadData(view: View, env: Env): Promise<Data | null> {
  const read = async (name: string) => (await env.FILES.get(name))?.json()
  const seasonFile = await read(`${view.year}.json`)
  if (!seasonFile) return null
  const season = seasonSchema.parse(seasonFile)
  if (view.page === 'season') return { season, session: null, replay: null }

  const weekend = season.weekends.find((one) => one.id === view.weekend)
  const files = weekend?.sessions.find((one) => one.id === view.session)?.files
  if (!files) return null
  const session = sessionSchema.parse(await read(files.session))
  // Only the comparison of qualifying laps needs to know where cars were. It is a big file.
  const needsReplay = view.page === 'qualifying' && files.replay
  const replay = needsReplay ? replaySchema.parse(await read(needsReplay)) : null
  return { season, session, replay }
}
