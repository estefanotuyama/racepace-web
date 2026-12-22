import type { Env } from '../settings'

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
