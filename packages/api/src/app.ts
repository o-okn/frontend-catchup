import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { HTTPException } from 'hono/http-exception'
import { createAuth, type AuthOptions } from './auth/auth.js'
import type { Db } from './db/client.js'
import { defaultWebOrigins } from './env.js'
import { errorBody } from './lib/errors.js'
import { rejectUntrustedOrigin, requireSession } from './middleware/auth.js'
import { chaos, type ChaosOptions } from './middleware/chaos.js'
import { projectRoutes } from './routes/projects.js'
import { taskRoutes } from './routes/tasks.js'
import type { AppEnv } from './types.js'

export type AppOptions = {
  db: Db
  chaos?: ChaosOptions
  auth?: Partial<AuthOptions>
}

export const createApp = ({
  db,
  chaos: chaosOptions,
  auth: authOptions = {},
}: AppOptions) => {
  const trustedOrigins = authOptions.trustedOrigins ?? defaultWebOrigins
  const auth = createAuth(db, {
    baseURL: authOptions.baseURL ?? 'http://localhost:8787',
    secret: authOptions.secret,
    trustedOrigins,
  })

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

  // CORS は最初に置く。後ろのミドルウェアが返す 401 / 503 にもヘッダーを付けるため
  app.use('/api/*', cors({ origin: trustedOrigins, credentials: true }))
  if (chaosOptions) {
    app.use('/api/*', chaos(chaosOptions))
  }

  // ログイン・ログアウト・セッションの取得は Better Auth に任せる。
  // 下の /api/* のミドルウェア（セッション必須）より先に登録して、ここで応答を返す
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw))

  app.use('/api/*', async (c, next) => {
    c.set('db', db)
    await next()
  })
  app.use('/api/*', rejectUntrustedOrigin(trustedOrigins))
  app.use('/api/*', requireSession(auth))

  return app
    .route('/api/projects', projectRoutes)
    .route('/api/tasks', taskRoutes)
}

export type AppType = ReturnType<typeof createApp>
