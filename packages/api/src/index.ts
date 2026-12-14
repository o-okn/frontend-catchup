import { serve } from '@hono/node-server'
import { createApp } from './app.js'
import { createDb } from './db/client.js'
import { loadEnv } from './env.js'

const env = loadEnv()
const app = createApp({
  db: createDb(env.DATABASE_URL),
  chaos: { delayMs: env.API_DELAY_MS, failureRate: env.API_FAILURE_RATE },
  auth: {
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    trustedOrigins: env.WEB_ORIGINS,
  },
})

const server = serve(
  {
    fetch: app.fetch,
    port: env.PORT,
  },
  (info) => {
    console.log(`API is running on http://localhost:${info.port}`)
    if (env.API_DELAY_MS > 0 || env.API_FAILURE_RATE > 0) {
      console.log(
        `API_DELAY_MS=${env.API_DELAY_MS} API_FAILURE_RATE=${env.API_FAILURE_RATE}`,
      )
    }
  },
)

process.on('SIGINT', () => {
  server.close()
  process.exit(0)
})
process.on('SIGTERM', () => {
  server.close((err) => {
    if (err) {
      console.error(err)
      process.exit(1)
    }
    process.exit(0)
  })
})
