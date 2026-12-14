import { test as base } from '@playwright/test'
import type { AppConfig } from '../apps.ts'

export type AppOptions = { app: AppConfig }

export const test = base.extend<AppOptions>({
  // playwright.config.ts のプロジェクトごとに上書きする
  app: [undefined as unknown as AppConfig, { option: true }],
})

export { expect } from '@playwright/test'
