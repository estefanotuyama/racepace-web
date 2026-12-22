// Writes the file formats as JSON Schema, so Python checks against the same definition.
import { writeFileSync } from 'node:fs'
import { replaySchema, seasonSchema, sessionSchema } from '@racepace/core/session'
import { z } from 'zod'

const formats = { session: sessionSchema, season: seasonSchema, replay: replaySchema }
for (const [name, schema] of Object.entries(formats)) {
  const file = new URL(`./${name}.json`, import.meta.url)
  writeFileSync(file, `${JSON.stringify(z.toJSONSchema(schema), null, 2)}\n`)
}
