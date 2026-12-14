import { afterEach, describe, expect, it } from 'vitest'
import { loadEnv } from '../src/env.js'
import { setupTestApp } from './setup.js'

let cleanup: (() => void) | undefined
afterEach(() => cleanup?.())

describe('遅延と失敗のスイッチ', () => {
  it('failureRate に当たると 503', async () => {
    const ctx = await setupTestApp({
      chaos: { delayMs: 0, failureRate: 0.5, random: () => 0.1 },
    })
    cleanup = ctx.cleanup
    const res = await ctx.request('/api/projects')
    expect(res.status).toBe(503)
    expect(await res.json()).toMatchObject({ error: { code: 'simulated_failure' } })
  })

  it('failureRate に当たらなければ通る', async () => {
    const ctx = await setupTestApp({
      chaos: { delayMs: 0, failureRate: 0.5, random: () => 0.9 },
    })
    cleanup = ctx.cleanup
    const res = await ctx.request('/api/projects')
    expect(res.status).toBe(200)
  })

  it('delayMs だけ遅らせる', async () => {
    const ctx = await setupTestApp({ chaos: { delayMs: 100, failureRate: 0 } })
    cleanup = ctx.cleanup
    const started = performance.now()
    const res = await ctx.request('/api/projects')
    expect(res.status).toBe(200)
    expect(performance.now() - started).toBeGreaterThanOrEqual(90)
  })

  it('/health には効かない', async () => {
    const ctx = await setupTestApp({
      chaos: { delayMs: 0, failureRate: 1, random: () => 0 },
    })
    cleanup = ctx.cleanup
    expect((await ctx.request('/health')).status).toBe(200)
  })

  it('環境変数を読む', () => {
    expect(loadEnv({})).toEqual({
      PORT: 8787,
      DATABASE_URL: 'file:local.db',
      API_DELAY_MS: 0,
      API_FAILURE_RATE: 0,
      BETTER_AUTH_URL: 'http://localhost:8787',
      WEB_ORIGINS: [
        'http://localhost:3000',
        'http://localhost:3001',
        'http://localhost:3002',
        'http://localhost:3003',
        'http://localhost:3004',
        'http://localhost:3005',
        'http://localhost:3006',
        'http://localhost:3007',
      ],
    })
    expect(
      loadEnv({ WEB_ORIGINS: 'http://localhost:5173, https://app.example.com' }).WEB_ORIGINS,
    ).toEqual(['http://localhost:5173', 'https://app.example.com'])
    expect(loadEnv({ WEB_ORIGINS: 'https://app.example.com/' }).WEB_ORIGINS).toEqual([
      'https://app.example.com',
    ])
    expect(() => loadEnv({ WEB_ORIGINS: 'not a url' })).toThrow()
    expect(() => loadEnv({ BETTER_AUTH_SECRET: 'short' })).toThrow()
    expect(loadEnv({ API_DELAY_MS: '500', API_FAILURE_RATE: '0.2' })).toMatchObject({
      API_DELAY_MS: 500,
      API_FAILURE_RATE: 0.2,
    })
    expect(() => loadEnv({ API_FAILURE_RATE: '2' })).toThrow()
  })
})
