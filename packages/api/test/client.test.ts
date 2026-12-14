import { afterAll, beforeAll, describe, expect, expectTypeOf, it } from 'vitest'
import { createClient, type InferResponseType } from '../src/client.js'
import { setupTestApp } from './setup.js'

let ctx: Awaited<ReturnType<typeof setupTestApp>>
let client: ReturnType<typeof createClient>

beforeAll(async () => {
  ctx = await setupTestApp()
  client = createClient('http://localhost:8787', {
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      ctx.request(input instanceof URL ? input.href : String(input), init),
  })
})
afterAll(() => ctx.cleanup())

describe('型付きクライアント', () => {
  it('タスクの一覧を型付きで取れる', async () => {
    const res = await client.api.projects[':projectId'].tasks.$get({
      param: { projectId: '1' },
      query: { status: 'todo', sort: 'dueAt', order: 'asc' },
    })
    expect(res.status).toBe(200)
    if (res.status !== 200) return
    const body = await res.json()
    expectTypeOf(body.items[0]!.status).toEqualTypeOf<'todo' | 'doing' | 'done'>()
    expect(body.items.every((t) => t.status === 'todo')).toBe(true)
  })

  it('エラーの型をステータスで分けられる', async () => {
    const res = await client.api.tasks[':taskId'].$get({ param: { taskId: '999' } })
    expect(res.status).toBe(404)
    if (res.status === 404) {
      const body = await res.json()
      expect(body.error.code).toBe('not_found')
    }
    type Res = InferResponseType<(typeof client.api.tasks)[':taskId']['$get'], 404>
    expectTypeOf<Res>().toHaveProperty('error')
  })

  it('未ログインの 401 も型に入っている', async () => {
    const anonymous = createClient('http://localhost:8787', {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        ctx.app.request(input instanceof URL ? input.href : String(input), init),
    })
    const res = await anonymous.api.projects.$get()
    expect(res.status).toBe(401)
    type Res = InferResponseType<typeof anonymous.api.projects.$get, 401>
    expectTypeOf<Res>().toHaveProperty('error')
  })

  it('SSR のように Cookie ヘッダーを headers で渡せば通る', async () => {
    const server = createClient('http://localhost:8787', {
      fetch: (input: RequestInfo | URL, init?: RequestInit) =>
        ctx.app.request(input instanceof URL ? input.href : String(input), init),
      headers: { Cookie: ctx.cookie },
    })
    const res = await server.api.projects.$get()
    expect(res.status).toBe(200)
  })

  it('メンバーでない 403 は型に入っている', () => {
    type Res = InferResponseType<(typeof client.api.tasks)[':taskId']['$patch'], 403>
    expectTypeOf<Res>().toHaveProperty('error')
  })

  it('作成の 422 を受け取れる', async () => {
    const res = await client.api.projects[':projectId'].tasks.$post({
      param: { projectId: '1' },
      json: { title: '' },
    })
    expect(res.status).toBe(422)
  })
})
