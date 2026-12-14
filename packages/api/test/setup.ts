import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/libsql/migrator'
import { createApp, type AppOptions } from '../src/app.js'
import { createDb } from '../src/db/client.js'
import { seed } from '../src/db/seed.js'

const migrationsFolder = fileURLToPath(new URL('../drizzle', import.meta.url))

export const setupTestApp = async (options: Omit<AppOptions, 'db'> = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'frontend-catchup-api-'))
  const db = createDb(`file:${join(dir, 'test.db')}`)
  await migrate(db, { migrationsFolder })
  await seed(db)
  const app = createApp({ db, ...options })
  const cleanup = () => {
    db.$client.close()
    rmSync(dir, { recursive: true, force: true })
  }
  return { app, db, cleanup }
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
