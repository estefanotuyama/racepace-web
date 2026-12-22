import { OpenTelemetry } from '@ai-sdk/otel'
import { type Attributes, context, trace } from '@opentelemetry/api'
import type { ReadableSpan, SpanProcessor } from '@opentelemetry/sdk-trace-base'
import { registerTelemetry } from 'ai'

registerTelemetry(new OpenTelemetry({ agentSpanName: 'functionId' }))

const USAGE = 'gen_ai.usage.'
const TOTAL_USAGE = 'gen_ai.aggregated_usage.'

/** Logfire adds up the tokens of every part, so the agent's own total would count them twice. */
const countTokensOnce: SpanProcessor = {
  onStart: () => {},
  onEnd({ name, attributes }: ReadableSpan) {
    if (!name.startsWith('invoke_agent')) return
    for (const key of Object.keys(attributes).filter((key) => key.startsWith(USAGE))) {
      const value = attributes[key]
      delete attributes[key]
      if (value !== undefined) attributes[TOTAL_USAGE + key.slice(USAGE.length)] = value
    }
  },
  forceFlush: async () => {},
  shutdown: async () => {},
}

export const telemetry = {
  service: { name: 'racepace-engineer' },
  additionalSpanProcessors: [countTokensOnce],
}

/** Gives the current trace a name a person can read in a list. */
export function nameTrace(name: string, attributes: Attributes): void {
  trace.getActiveSpan()?.updateName(name).setAttributes(attributes)
}

/** Times an answer until its last word. The span around it already ends when the first one is sent. */
export async function traceAnswer(answer: () => Promise<Response>): Promise<Response> {
  const span = trace.getTracer('racepace').startSpan('answer')
  try {
    const response = await context.with(trace.setSpan(context.active(), span), answer)
    const end = () => span.end()
    const body = response.body?.pipeThrough(new TransformStream({ flush: end, cancel: end }))
    return new Response(body, response)
  } catch (error) {
    span.recordException(error instanceof Error ? error : String(error))
    span.end()
    throw error
  }
}
