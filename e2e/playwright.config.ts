import { defineConfig, devices } from '@playwright/test'
import { apiPort, apps } from './apps.ts'
import type { AppOptions } from './tests/fixtures.ts'

export default defineConfig<AppOptions>({
  testDir: './tests',
  // アプリごとの 8 つのテストを並べて走らせる。データはアプリ名で分けている（docs/11-testing.md）
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    trace: 'retain-on-failure',
  },
  projects: apps.map((app) => ({
    name: app.name,
    use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${app.port}`, app },
  })),
  webServer: [
    {
      name: 'api',
      // 実行ごとに E2E 用の DB（packages/api/e2e.db）を作り直してから立てる
      command: 'node ../../e2e/scripts/reset-db.mjs && node dist/index.js',
      cwd: '../packages/api',
      env: { PORT: String(apiPort), DATABASE_URL: 'file:e2e.db' },
      url: `http://localhost:${apiPort}/api/auth/get-session`,
      reuseExistingServer: false,
      stdout: 'ignore',
    },
    ...apps.map((app) => ({
      name: app.name,
      command: app.start,
      cwd: `../apps/${app.dir}`,
      env: { PORT: String(app.port), ...app.env },
      url: `http://localhost:${app.port}/login`,
      reuseExistingServer: false,
      stdout: 'ignore' as const,
    })),
  ],
})
