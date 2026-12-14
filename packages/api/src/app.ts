import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import type { Db } from './db/client.js'
import { errorBody } from './lib/errors.js'
import { chaos, type ChaosOptions } from './middleware/chaos.js'
import { projectRoutes } from './routes/projects.js'
import { taskRoutes } from './routes/tasks.js'
import type { AppEnv } from './types.js'

export type AppOptions = {
  db: Db
  chaos?: ChaosOptions
}

export const createApp = ({ db, chaos: chaosOptions }: AppOptions) => {
  const app = new Hono<AppEnv>()

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      const code = err.status === 404 ? 'not_found' : 'bad_request'
      return c.json(errorBody(code, err.message), err.status)
    }
    console.error(err)
    return c.json(errorBody('internal_error', 'サーバー内部のエラーです'), 500)
  })
  app.notFound((c) => c.json(errorBody('not_found', 'ルートが見つかりません'), 404))

  app.get('/health', (c) => c.json({ ok: true }, 200))

  app.use('/api/*', async (c, next) => {
    c.set('db', db)
    await next()
  })
  if (chaosOptions) {
    app.use('/api/*', chaos(chaosOptions))
  }

  return app
    .route('/api/projects', projectRoutes)
    .route('/api/tasks', taskRoutes)
}

export type AppType = ReturnType<typeof createApp>
