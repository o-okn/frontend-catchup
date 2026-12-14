import { defineMiddleware } from 'hono/handler'
import type { Auth } from '../auth/auth.js'
import { errorBody } from '../lib/errors.js'
import type { AppEnv } from '../types.js'

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

export const requireSession = (auth: Auth) =>
  defineMiddleware<AppEnv>(async (c, next) => {
    const { headers, response: result } = await auth.api.getSession({
      headers: c.req.raw.headers,
      returnHeaders: true,
    })
    // セッションの期限を延ばしたときや、壊れた Cookie を消すときに Set-Cookie が返る。
    // ブラウザの Cookie の期限も揃えるため、そのままレスポンスに載せる
    for (const cookie of headers.getSetCookie()) {
      c.header('Set-Cookie', cookie, { append: true })
    }
    if (!result) {
      return c.json(errorBody('unauthorized', 'ログインしてください'), 401)
    }
    c.set('user', result.user)
    c.set('session', result.session)
    await next()
  })

export const rejectUntrustedOrigin = (trustedOrigins: readonly string[]) =>
  defineMiddleware(async (c, next) => {
    const origin = c.req.header('origin')
    if (
      !safeMethods.has(c.req.method) &&
      origin !== undefined &&
      !trustedOrigins.includes(origin)
    ) {
      return c.json(
        errorBody('forbidden', 'このオリジンからの変更は受け付けません'),
        403,
      )
    }
    await next()
  })
