import { defineConfig, devices } from '@playwright/test'
import e2e from './playwright.config.ts'

// docs/13-build-and-performance.md の測定。E2E（playwright.config.ts）と同じく、API と 8 つのアプリの本番のビルドを立てる。
// 測定どうしが CPU を取り合わないよう、1 つずつ順に流す
export default defineConfig({
  testDir: './perf',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 300_000,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'] },
  webServer: e2e.webServer,
})
