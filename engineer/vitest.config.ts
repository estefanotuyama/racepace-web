import { cloudflareTest } from '@cloudflare/vitest-plugin'
import { defineConfig } from 'vitest/config'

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
          // Nothing listens here, so every test also shows that questions survive without Logfire.
          LOGFIRE_BASE_URL: 'http://127.0.0.1:9',
        },
      },
    }),
  ],
})
