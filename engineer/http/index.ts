import { questionSchema } from '@racepace/core/protocol'
import { serveFile } from '../data'
import { checkSettings, type Env } from '../settings'

const COOKIE = 'conversation'
const DAY_S = 24 * 60 * 60

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  checkSettings(env)
  const { pathname } = new URL(request.url)
  if (pathname.startsWith('/files/') && request.method === 'GET') {
    return serveFile(pathname.slice('/files/'.length), env)
  }
  if (pathname !== '/api/questions') return Response.json({ error: 'not_found' }, { status: 404 })
  if (request.method !== 'POST')
    return Response.json(
      { error: 'method_not_allowed' },
      { status: 405, headers: { allow: 'POST' } },
    )

  const question = questionSchema.safeParse(await readJson(request))
  if (!question.success) return Response.json({ error: 'invalid_question' }, { status: 400 })

  const known = question.data.startsOver ? null : conversationId(request, env)
  const id = known ?? env.CONVERSATIONS.newUniqueId()
  const conversation = env.CONVERSATIONS.get(id)
  const answer = await conversation.fetch('https://conversation/questions', {
    method: 'POST',
    body: JSON.stringify(question.data),
  })

  const response = new Response(answer.body, answer)
  response.headers.append(
    'set-cookie',
    `${COOKIE}=${id}; Path=/api; Max-Age=${DAY_S}; HttpOnly; Secure; SameSite=Strict`,
  )
  return response
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch (error) {
    if (error instanceof SyntaxError) return null
    throw error
  }
}

/** The id from the visitor's cookie, or null when this server did not issue it. */
function conversationId(request: Request, env: Env): DurableObjectId | null {
  const cookie = request.headers
    .get('cookie')
    ?.split('; ')
    .find((pair) => pair.startsWith(`${COOKIE}=`))
  if (!cookie) return null
  try {
    return env.CONVERSATIONS.idFromString(cookie.slice(COOKIE.length + 1))
  } catch (error) {
    if (error instanceof TypeError) return null
    throw error
  }
}
