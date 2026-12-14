import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { sessions } from '../src/db/schema.js'
import { json, login, setupTestApp, withCookie } from './setup.js'

let ctx: Awaited<ReturnType<typeof setupTestApp>>

beforeAll(async () => {
  ctx = await setupTestApp()
})
afterAll(() => ctx.cleanup())

const signIn = (email: string, password: string, headers: Record<string, string> = {}) =>
  ctx.app.request('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify({ email, password }),
  })

describe('未ログイン', () => {
  it('Cookie なしは 401', async () => {
    for (const path of ['/api/projects', '/api/projects/1/tasks', '/api/tasks/1']) {
      const res = await ctx.app.request(path)
      expect(res.status).toBe(401)
      expect(await res.json()).toMatchObject({ error: { code: 'unauthorized' } })
    }
  })

  it('でたらめな Cookie も 401', async () => {
    const res = await withCookie(ctx.app, 'better-auth.session_token=nope.nope')('/api/projects')
    expect(res.status).toBe(401)
  })

  it('/health はログインなしで通る', async () => {
    expect((await ctx.app.request('/health')).status).toBe(200)
  })
})

describe('ログイン', () => {
  it('HttpOnly・SameSite=Lax のセッション Cookie が付き、セッションを取れる', async () => {
    const res = await signIn('ren@example.com', 'password1234')
    expect(res.status).toBe(200)
    const [setCookie] = res.headers.getSetCookie()
    expect(setCookie).toMatch(/^better-auth\.session_token=/)
    expect(setCookie).toMatch(/HttpOnly/i)
    expect(setCookie).toMatch(/SameSite=Lax/i)
    expect(setCookie).toMatch(/Path=\//i)

    const cookie = setCookie!.split(';')[0]!
    const session = await withCookie(ctx.app, cookie)('/api/auth/get-session')
    expect(session.status).toBe(200)
    expect(await session.json()).toMatchObject({
      user: { id: 'user-ren', email: 'ren@example.com', name: '鈴木 蓮' },
      session: { userId: 'user-ren' },
    })
  })

  it('パスワードが違えば 401 で Cookie は付かない', async () => {
    const res = await signIn('ren@example.com', 'wrong-password')
    expect(res.status).toBe(401)
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it('未ログインの get-session は null', async () => {
    const res = await ctx.app.request('/api/auth/get-session')
    expect(res.status).toBe(200)
    expect(await res.json()).toBeNull()
  })

  it('新規登録はできない（シードのユーザーだけ）', async () => {
    const res = await ctx.app.request(
      '/api/auth/sign-up/email',
      json('POST', { email: 'new@example.com', password: 'password1234', name: '新規' }),
    )
    expect(res.status).toBeGreaterThanOrEqual(400)
  })

  it('1 日以上前のセッションを使うと期限が延び、API の応答で Cookie も更新される', async () => {
    const cookie = await login(ctx.app, 'ren@example.com')
    const token = decodeURIComponent(cookie.split('=')[1]!).split('.')[0]!
    // 期限まで残り 5 日 = 作ってから 2 日たったセッションにする
    const fiveDaysLater = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
    await ctx.db.update(sessions).set({ expiresAt: fiveDaysLater }).where(eq(sessions.token, token))

    const res = await withCookie(ctx.app, cookie)('/api/projects')
    expect(res.status).toBe(200)
    expect(res.headers.getSetCookie().join('\n')).toMatch(/better-auth\.session_token=.*Max-Age=604800/)
    const [row] = await ctx.db.select().from(sessions).where(eq(sessions.token, token))
    expect(row!.expiresAt.getTime()).toBeGreaterThan(fiveDaysLater.getTime())
  })

  it('ログアウトすると同じ Cookie では 401', async () => {
    const cookie = await login(ctx.app, 'yui@example.com')
    const request = withCookie(ctx.app, cookie)
    expect((await request('/api/projects')).status).toBe(200)
    const out = await request('/api/auth/sign-out', {
      ...json('POST', {}),
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3000' },
    })
    expect(out.status).toBe(200)
    expect((await request('/api/projects')).status).toBe(401)
  })
})

describe('プロジェクトのメンバーでなければ 403', () => {
  // 蓮はプロジェクト 1 だけのメンバー。プロジェクト 2 のタスクは 17〜30
  let asRen: ReturnType<typeof withCookie>
  beforeAll(async () => {
    asRen = withCookie(ctx.app, await login(ctx.app, 'ren@example.com'))
  })

  it('一覧には自分がメンバーのプロジェクトだけが出る', async () => {
    const body = await (await asRen('/api/projects')).json()
    expect(body.items.map((p: { id: number }) => p.id)).toEqual([1])
  })

  it.each([
    ['GET', '/api/projects/2', undefined],
    ['GET', '/api/projects/2/tasks', undefined],
    ['POST', '/api/projects/2/tasks', { title: 'x' }],
    ['GET', '/api/tasks/17', undefined],
    ['PATCH', '/api/tasks/17', { title: 'x' }],
    ['DELETE', '/api/tasks/17', undefined],
    ['GET', '/api/tasks/17/comments', undefined],
    ['POST', '/api/tasks/17/comments', { body: 'x' }],
  ])('%s %s', async (method, path, body) => {
    const res = await asRen(path, body ? json(method, body) : { method })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ error: { code: 'forbidden' } })
  })

  it('ないものは 403 ではなく 404', async () => {
    expect((await asRen('/api/projects/999')).status).toBe(404)
    expect((await asRen('/api/tasks/999')).status).toBe(404)
  })

  it('メンバーのプロジェクトは読める', async () => {
    expect((await asRen('/api/projects/1')).status).toBe(200)
    expect((await asRen('/api/tasks/1')).status).toBe(200)
  })
})

describe('CORS とオリジン', () => {
  it('アプリのオリジンからのプリフライトに credentials 付きで答える', async () => {
    const res = await ctx.app.request('/api/tasks/1', {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:3001',
        'Access-Control-Request-Method': 'PATCH',
        'Access-Control-Request-Headers': 'content-type',
      },
    })
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3001')
    expect(res.headers.get('Access-Control-Allow-Credentials')).toBe('true')
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('PATCH')
  })

  it('知らないオリジンには Access-Control-Allow-Origin を返さない', async () => {
    const res = await ctx.app.request('/api/projects', {
      method: 'OPTIONS',
      headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' },
    })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('ログインの応答と 401 にも CORS のヘッダーが付く', async () => {
    const ok = await signIn('aoi@example.com', 'password1234', { Origin: 'http://localhost:3004' })
    expect(ok.status).toBe(200)
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3004')
    const unauthorized = await ctx.app.request('/api/projects', {
      headers: { Origin: 'http://localhost:3004' },
    })
    expect(unauthorized.status).toBe(401)
    expect(unauthorized.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:3004')
  })

  it('ブラウザ（Fetch Metadata 付き）から知らないオリジンでログインすると Better Auth が断る', async () => {
    const res = await signIn('aoi@example.com', 'password1234', {
      Origin: 'https://evil.example',
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-Mode': 'cors',
    })
    expect(res.status).toBe(403)
    expect(res.headers.getSetCookie()).toEqual([])
  })

  it('Cookie 付きの POST /api/auth/* は Origin がないと Better Auth が断る（SSR からのログアウトは Origin を付ける）', async () => {
    const cookie = await login(ctx.app, 'yui@example.com')
    const request = withCookie(ctx.app, cookie)
    const noOrigin = await request('/api/auth/sign-out', json('POST', {}))
    expect(noOrigin.status).toBe(403)
    const withOrigin = await request('/api/auth/sign-out', {
      ...json('POST', {}),
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3001' },
    })
    expect(withOrigin.status).toBe(200)
  })

  it('知らないオリジンからの変更は Cookie があっても 403', async () => {
    const res = await ctx.request('/api/tasks/1/comments', {
      ...json('POST', { body: 'x' }),
      headers: { 'Content-Type': 'application/json', Origin: 'https://evil.example' },
    })
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ error: { code: 'forbidden' } })
  })

  it('アプリのオリジンからの変更は通る', async () => {
    const res = await ctx.request('/api/tasks/1/comments', {
      ...json('POST', { body: 'x' }),
      headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3002' },
    })
    expect(res.status).toBe(201)
  })
})
