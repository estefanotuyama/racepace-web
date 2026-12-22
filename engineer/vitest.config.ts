import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

/** A real season and race. The tests put them in the storage under the names the season gives. */
const fixture = (name: string): unknown =>
  JSON.parse(
    gunzipSync(
      readFileSync(new URL(`../evals/fixtures/${name}.json.gz`, import.meta.url)),
    ).toString(),
  )

export default defineConfig({
  // The first test also starts Cloudflare's runtime, which takes seconds on a fresh machine.
  test: { testTimeout: 30_000 },
  plugins: [
    cloudflareTest({
      wrangler: { configPath: './wrangler.jsonc' },
      miniflare: {
        bindings: {
          LOGFIRE_TOKEN: 'test',
          LOGFIRE_ENVIRONMENT: 'development',
          ENGINEER: 'fake',
          SEASON: fixture('2026') as never,
          RACE: fixture('2026-abu-dhabi-race.session') as never,
          // Nothing listens here, so every test also shows that questions survive without Logfire.
          LOGFIRE_BASE_URL: 'http://127.0.0.1:9',
        },
      },
    }),
  ],
})
