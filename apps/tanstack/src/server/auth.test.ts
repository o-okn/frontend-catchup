import { isRedirect } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const requestHeaders = new Headers()
const appendResponseHeader = vi.fn()

// createServerFn はビルド時に Vite のプラグインが「サーバーでは関数、ブラウザでは RPC」に書き換える。
// テストではプラグインを通さないので、validator と handler をそのまま呼ぶ形に差し替える
vi.mock('@tanstack/react-start', () => {
  type Handler = (ctx: { data: unknown }) => unknown
  const builder = (validate: (data: unknown) => unknown = (d) => d) => ({
    validator: (v: (data: unknown) => unknown) => builder(v),
    handler: (fn: Handler) => (opts?: { data?: unknown }) =>
      fn({ data: validate(opts?.data) }),
  })
  return { createServerFn: () => builder() }
})
vi.mock('@tanstack/react-start/server', () => ({
  getRequestHeader: (name: string) => requestHeaders.get(name) ?? undefined,
  appendResponseHeader,
}))

const { getCurrentUser, login, logout } = await import('./auth')

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  requestHeaders.set('origin', 'http://localhost:3002')
})

afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
  appendResponseHeader.mockReset()
  for (const key of [...requestHeaders.keys()]) requestHeaders.delete(key)
})

async function thrown(promise: unknown): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('投げなかった')
}

test('ログインできる: API の Set-Cookie を書き写し、元のページへ戻す', async () => {
  const setCookie =
    'better-auth.session_token=abc.def; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax'
  fetchMock.mockResolvedValue(
    new Response('{}', { headers: { 'set-cookie': setCookie } }),
  )
  const error = await thrown(
    login({
      data: {
        email: 'aoi@example.com',
        password: 'password1234',
        redirect: '/?page=2',
      },
    }),
  )
  expect(isRedirect(error) && error.options.href).toBe('/?page=2')

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('http://localhost:8787/api/auth/sign-in/email')
  expect(new Headers(init?.headers).get('origin')).toBe('http://localhost:3002')
  expect(appendResponseHeader).toHaveBeenCalledWith('set-cookie', [setCookie])
})

test('パスワードが違えばエラーを返し、Cookie は付けない', async () => {
  fetchMock.mockResolvedValue(new Response('{}', { status: 401 }))
  const result = await login({
    data: { email: 'aoi@example.com', password: 'wrong' },
  })
  expect(result).toEqual({ error: 'メールアドレスかパスワードが違います' })
  expect(appendResponseHeader).not.toHaveBeenCalled()
})

test('外のサイトには戻さない', async () => {
  fetchMock.mockResolvedValue(new Response('{}'))
  const error = await thrown(
    login({
      data: { email: 'a', password: 'b', redirect: 'https://evil.example.com' },
    }),
  )
  expect(isRedirect(error) && error.options.href).toBe('/')
})

test('ログアウトできる: Cookie と Origin を付けて API を呼び、ログイン画面へ', async () => {
  requestHeaders.set('cookie', 'better-auth.session_token=abc.def')
  const setCookie = 'better-auth.session_token=; Max-Age=0; Path=/; HttpOnly'
  fetchMock.mockResolvedValue(
    new Response('{}', { headers: { 'set-cookie': setCookie } }),
  )
  const error = await thrown(logout())
  expect(isRedirect(error) && error.options.to).toBe('/login')

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('http://localhost:8787/api/auth/sign-out')
  const sent = new Headers(init?.headers)
  expect(sent.get('cookie')).toBe('better-auth.session_token=abc.def')
  expect(sent.get('origin')).toBe('http://localhost:3002')
  expect(appendResponseHeader).toHaveBeenCalledWith('set-cookie', [setCookie])
})

test('getCurrentUser: 未ログインなら null', async () => {
  fetchMock.mockResolvedValue(Response.json(null))
  expect(await getCurrentUser()).toBeNull()
})

test('getCurrentUser: Cookie を転送し、ユーザーの名前などだけを返す', async () => {
  requestHeaders.set('cookie', 'better-auth.session_token=abc.def')
  fetchMock.mockResolvedValue(
    Response.json({
      session: { token: 'secret' },
      user: { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' },
    }),
  )
  expect(await getCurrentUser()).toEqual({
    id: 'user-aoi',
    name: '佐藤 葵',
    email: 'aoi@example.com',
  })
  const [, init] = fetchMock.mock.calls[0]
  expect(new Headers(init?.headers).get('cookie')).toBe(
    'better-auth.session_token=abc.def',
  )
})
