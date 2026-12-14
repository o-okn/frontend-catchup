import { isNotFound, isRedirect } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const requestHeaders = new Headers()
const abort = new AbortController()
const request = new Request('http://localhost:3002/_serverFn/x', {
  signal: abort.signal,
})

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
  getRequest: () => request,
}))

const { getProject, getProjects, getTask, getTasks } =
  await import('./projects')

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  requestHeaders.set('cookie', 'better-auth.session_token=abc.def')
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const json = (body: unknown, status = 200) => Response.json(body, { status })

async function thrown(promise: unknown): Promise<unknown> {
  try {
    await promise
  } catch (error) {
    return error
  }
  throw new Error('投げなかった')
}

test('Cookie を転送してプロジェクトを取る', async () => {
  fetchMock.mockResolvedValue(json({ id: 1, name: '社内ポータル' }))
  expect(await getProject({ data: { projectId: 1 } })).toMatchObject({ id: 1 })
  const [input, init] = fetchMock.mock.calls[0]
  expect(String(input)).toBe('http://localhost:8787/api/projects/1')
  expect(new Headers(init?.headers).get('cookie')).toBe(
    'better-auth.session_token=abc.def',
  )
})

test('404 と 403 は notFound を投げる', async () => {
  fetchMock.mockResolvedValueOnce(json({}, 404))
  expect(isNotFound(await thrown(getTask({ data: { taskId: 999 } })))).toBe(
    true,
  )
  fetchMock.mockResolvedValueOnce(json({}, 403))
  expect(isNotFound(await thrown(getTasks({ data: { projectId: 2 } })))).toBe(
    true,
  )
})

test('401 はログイン画面への redirect を投げる', async () => {
  fetchMock.mockResolvedValue(json({}, 401))
  const error = await thrown(getProjects())
  expect(isRedirect(error)).toBe(true)
})

test('それ以外の失敗は Error を投げる（errorComponent が受ける）', async () => {
  fetchMock.mockResolvedValue(json({}, 503))
  const error = await thrown(getTasks({ data: { projectId: 1 } }))
  expect(error).toBeInstanceOf(Error)
  expect((error as Error).message).toBe('タスクを読み込めませんでした（503）')
})

test('検索パラメータを確かめ直して API のクエリにし、リクエストの signal を渡す', async () => {
  fetchMock.mockResolvedValue(
    json({ items: [], page: 2, perPage: 10, total: 0, totalPages: 0 }),
  )
  await getTasks({
    data: {
      projectId: 1,
      // RPC は誰からでも呼べるので、型どおりでない値が来ても捨てる
      search: { status: 'todo', page: 2, sort: 'id' } as never,
    },
  })
  const [input, init] = fetchMock.mock.calls[0]
  const url = new URL(String(input))
  expect(url.pathname).toBe('/api/projects/1/tasks')
  expect(Object.fromEntries(url.searchParams)).toEqual({
    status: 'todo',
    page: '2',
    perPage: '10',
  })
  expect(init?.signal).toBe(request.signal)
})
