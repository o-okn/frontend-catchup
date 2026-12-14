import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { seed } from '../src/db/seed.js'
import { login, setupTestApp, withCookie } from './setup.js'

let ctx: Awaited<ReturnType<typeof setupTestApp>>

beforeAll(async () => {
  ctx = await setupTestApp()
})
afterAll(() => ctx.cleanup())

describe('GET /api/projects', () => {
  it('プロジェクトの一覧を返す', async () => {
    const res = await ctx.request('/api/projects')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items.map((p: { name: string }) => p.name)).toEqual([
      'Web サイトのリニューアル',
      'モバイルアプリ',
    ])
  })
})

describe('GET /api/projects/:projectId', () => {
  it('メンバーとタグを含めて返す', async () => {
    const res = await ctx.request('/api/projects/1')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.members).toHaveLength(3)
    expect(body.tags.map((t: { name: string }) => t.name)).toContain('API')
  })

  it('ないプロジェクトは 404', async () => {
    const res = await ctx.request('/api/projects/999')
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ error: { code: 'not_found' } })
  })

  it('ID が数でなければ 400', async () => {
    const res = await ctx.request('/api/projects/abc')
    expect(res.status).toBe(400)
    expect(await res.json()).toMatchObject({ error: { code: 'bad_request' } })
  })
})

describe('ルートがない', () => {
  it('JSON の 404 を返す', async () => {
    const res = await ctx.request('/api/nothing')
    expect(res.status).toBe(404)
    expect(await res.json()).toMatchObject({ error: { code: 'not_found' } })
  })
})

describe('シード', () => {
  it('入れ直しても ID は 1 から振られる', async () => {
    await seed(ctx.db)
    // シードはセッションも消すので、ログインし直す
    const request = withCookie(ctx.app, await login(ctx.app, 'aoi@example.com'))
    const res = await request('/api/projects')
    const body = await res.json()
    expect(body.items.map((p: { id: number }) => p.id)).toEqual([1, 2])
    const tasks = await (await request('/api/projects/1/tasks?sort=createdAt&order=asc&perPage=1')).json()
    expect(tasks.items[0].id).toBe(1)
  })
})
