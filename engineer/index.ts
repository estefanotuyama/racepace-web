import { instrumentDO } from '@pydantic/logfire-cf-workers'
import { Conversation as ConversationObject } from './conversation'
import { handleRequest } from './http'
import type { Env } from './settings'
import { telemetry } from './telemetry'

export { Limits } from './limits'

// The trace starts here. Tracing the web entry too would push it past the free plan's 10 ms.
export const Conversation = instrumentDO(ConversationObject, telemetry)

export default { fetch: handleRequest } satisfies ExportedHandler<Env>
