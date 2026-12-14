import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { createApp, type AppOptions } from '../src/app.js'
import { createDb } from '../src/db/client.js'
import { seed, seedPassword } from '../src/db/seed.js'

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url))

type App = ReturnType<typeof createApp>

/** シードのユーザーでログインし、`Cookie` ヘッダーに載せる値（`name=value`）を返す */
export const login = async (app: App, email: string, password = seedPassword) => {
  const res = await app.request('/api/auth/sign-in/email', json('POST', { email, password }))
  if (res.status !== 200) {
    throw new Error(`ログインできませんでした: ${res.status} ${await res.text()}`)
  }
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ')
}

/** Cookie を付けて app.request() を呼ぶ */
export const withCookie = (app: App, cookie: string) =>
  (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers)
    headers.set('Cookie', cookie)
    return app.request(path, { ...init, headers })
  }

/**
 * 一時ファイルの DB にマイグレーションとシードを入れてアプリを作る。
 * `request` は 2 つのプロジェクトの両方のメンバーである葵（aoi@example.com）でログインした状態で呼ぶ
 */
export const setupTestApp = async (options: Omit<AppOptions, 'db'> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'frontend-catchup-api-'))
  const db = createDb(`file:${join(dir, 'test.db')}`)
  await migrate(db, { migrationsFolder })
  await seed(db)
  const app = createApp({ db, ...options })
  // 遅延・失敗のスイッチを入れたアプリでもログインできるよう、ログインはスイッチなしのアプリで行う。
  // セッションは DB にあるので、同じ DB を使うアプリならどちらでも通る
  const cookie = await login(
    options.chaos ? createApp({ db, auth: options.auth }) : app,
    'aoi@example.com',
  )
  const request = withCookie(app, cookie)
  const cleanup = () => {
    db.$client.close()
    rmSync(dir, { recursive: true, force: true })
  }
  return { app, db, cookie, request, cleanup }
}

export function json(method: string, body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}
