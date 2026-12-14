import { defineConfig, devices } from '@playwright/test'
import e2e from './playwright.config.ts'

// docs/14-styling.md の観察。E2E（playwright.config.ts）と同じく、API と 8 つのアプリの本番のビルドを立てて、
// /lab/styling の生成されたセレクタと CSS の届き方を表で出す。テストの合否ではなく観察のためのもの
export default defineConfig({
  testDir: './styling',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: 'list',
  use: { ...devices['Desktop Chrome'] },
  webServer: e2e.webServer,
})
