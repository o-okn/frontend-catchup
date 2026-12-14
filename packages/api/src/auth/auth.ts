import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import type { Db } from '../db/client.js'
import * as schema from '../db/schema.js'

export type AuthOptions = {
  /** API 自身の URL。Better Auth はこの下の `/api/auth` にルートを置く */
  baseURL: string
  /** Cookie の署名などに使う。未指定なら Better Auth の開発用の既定値（本番では起動時にエラー） */
  secret?: string | undefined
  /** ブラウザから API を呼んでよいオリジン（各アプリの URL）。CORS と CSRF の確認の両方に使う */
  trustedOrigins: string[]
}

export const createAuth = (db: Db, options: AuthOptions) =>
  betterAuth({
    baseURL: options.baseURL,
    secret: options.secret,
    trustedOrigins: options.trustedOrigins,
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      usePlural: true,
      schema,
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
    },
    advanced: {
      // Better Auth は NODE_ENV=test（Vitest）のときオリジンの確認を既定で切る。
      // テストでも開発・本番と同じ確認を通すため、明示的に有効にしておく
      disableOriginCheck: false,
    },
    telemetry: { enabled: false },
  })

export type Auth = ReturnType<typeof createAuth>
export type AuthSession = NonNullable<Awaited<ReturnType<Auth['api']['getSession']>>>
