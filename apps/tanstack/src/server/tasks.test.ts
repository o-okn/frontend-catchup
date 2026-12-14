import { isRedirect } from '@tanstack/react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const requestHeaders = new Headers()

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
}))

const { changeStatus, createTask, postComment, updateTask } =
  await import('./tasks')

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock)
  requestHeaders.set('cookie', 'better-auth.session_token=abc.def')
  requestHeaders.set('origin', 'http://localhost:3002')
})
afterEach(() => {
  vi.unstubAllGlobals()
  fetchMock.mockReset()
})

const json = (body: unknown, status = 200) => Response.json(body, { status })

const values = {
  title: 'お知らせを出す',
  body: '',
  status: 'doing',
  priority: 'high',
  dueAt: '2026-12-20',
  assigneeId: '',
}

test('作成できる: Cookie と Origin を付けて POST し、作ったタスクの ID を返す', async () => {
  fetchMock.mockResolvedValue(json({ id: 31, projectId: 1 }, 201))
  expect(await createTask({ data: { projectId: 1, values } })).toEqual({
    ok: true,
    value: { id: 31, projectId: 1 },
  })
  const [input, init] = fetchMock.mock.calls[0]
  expect(String(input)).toBe('http://localhost:8787/api/projects/1/tasks')
  const headers = new Headers(init?.headers)
  expect(headers.get('cookie')).toBe('better-auth.session_token=abc.def')
  expect(headers.get('origin')).toBe('http://localhost:3002')
  // 空の担当者は null（なし）
  expect(JSON.parse(String(init?.body))).toMatchObject({
    title: 'お知らせを出す',
    dueAt: '2026-12-20',
    assigneeId: null,
  })
})

test('API の 422 は入力欄ごとのエラーとして値で返す', async () => {
  fetchMock.mockResolvedValue(
    json(
      {
        error: {
          code: 'invalid_reference',
          message: '参照先が不正です',
          issues: [
            {
              path: 'assigneeId',
              message: '担当者はメンバーから選んでください',
            },
          ],
        },
      },
      422,
    ),
  )
  expect(await updateTask({ data: { taskId: 2, values } })).toEqual({
    ok: false,
    message: '入力を確かめてください',
    fieldErrors: { assigneeId: '担当者はメンバーから選んでください' },
  })
})

test('401 はログイン画面への redirect を投げる（useServerFn が遷移する）', async () => {
  fetchMock.mockResolvedValue(json({}, 401))
  const error = await postComment({ data: { taskId: 2, body: 'よろしく' } })
    .then(() => undefined)
    .catch((e: unknown) => e)
  expect(isRedirect(error)).toBe(true)
})

test('サーバー関数は RPC として誰からでも呼べるので、ID とステータスを確かめ直す', async () => {
  expect(() =>
    changeStatus({ data: { taskId: 2, status: 'archived' as never } }),
  ).toThrow('ステータスが不正です')
  expect(() => createTask({ data: { projectId: 0, values } })).toThrow(
    'ID が不正です',
  )
  expect(fetchMock).not.toHaveBeenCalled()
})

test('ステータスを変える: status だけを PATCH する', async () => {
  fetchMock.mockResolvedValue(json({ id: 2, status: 'done' }))
  expect(await changeStatus({ data: { taskId: 2, status: 'done' } })).toEqual({
    ok: true,
    value: null,
  })
  const [input, init] = fetchMock.mock.calls[0]
  expect(String(input)).toBe('http://localhost:8787/api/tasks/2')
  expect(init?.method).toBe('PATCH')
  expect(JSON.parse(String(init?.body))).toEqual({ status: 'done' })
})
