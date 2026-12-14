import { notFound, redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequest, getRequestHeader } from '@tanstack/react-start/server'
import { createClient } from 'api/client'
import { apiUrl } from '#/lib/api'
import { toApiQuery, validateTaskSearch } from '#/lib/task-search'
import type { TaskSearch } from '#/lib/task-search'

function client() {
  return createClient(apiUrl(), {
    // ブラウザから来たリクエストの Cookie ヘッダーを、そのまま API に転送する
    headers: { cookie: getRequestHeader('cookie') ?? '' },
  })
}

// API の失敗をルートの分岐に変える。サーバー関数で投げた redirect・notFound・Error は、
// 呼んだ側（loader）でも同じものとして投げ直される。
// 401 はログイン画面へ、404 と 403（メンバーでない）は notFoundComponent へ、それ以外は errorComponent へ
function fail(res: { status: number }, what: string): never {
  if (res.status === 401) throw redirect({ to: '/login' })
  if (res.status === 404 || res.status === 403) throw notFound()
  throw new Error(`${what}を読み込めませんでした（${res.status}）`)
}

const byProject = (data: { projectId: number }) => ({
  projectId: data.projectId,
})
const byTask = (data: { taskId: number }) => ({ taskId: data.taskId })

export const getProjects = createServerFn({ method: 'GET' }).handler(
  async () => {
    const res = await client().api.projects.$get()
    if (res.status !== 200) fail(res, 'プロジェクト')
    return (await res.json()).items
  },
)

export const getProject = createServerFn({ method: 'GET' })
  .validator(byProject)
  .handler(async ({ data }) => {
    const res = await client().api.projects[':projectId'].$get({
      param: { projectId: String(data.projectId) },
    })
    if (res.status !== 200) fail(res, 'プロジェクト')
    return res.json()
  })

// サーバー関数は RPC として誰からでも呼べるので、検索パラメータもここで確かめ直す
const byProjectAndSearch = (data: {
  projectId: number
  search?: TaskSearch
}) => ({
  projectId: data.projectId,
  search: validateTaskSearch(data.search ?? {}),
})

export const getTasks = createServerFn({ method: 'GET' })
  .validator(byProjectAndSearch)
  .handler(async ({ data }) => {
    const res = await client().api.projects[':projectId'].tasks.$get(
      {
        param: { projectId: String(data.projectId) },
        query: toApiQuery(data.search),
      },
      // ブラウザがこの RPC を取り消したら（次の絞り込みが始まった）、API への問い合わせも止める
      { init: { signal: getRequest().signal } },
    )
    if (res.status !== 200) fail(res, 'タスク')
    return res.json()
  })

export const getTask = createServerFn({ method: 'GET' })
  .validator(byTask)
  .handler(async ({ data }) => {
    const res = await client().api.tasks[':taskId'].$get({
      param: { taskId: String(data.taskId) },
    })
    if (res.status !== 200) fail(res, 'タスク')
    return res.json()
  })

export const getComments = createServerFn({ method: 'GET' })
  .validator(byTask)
  .handler(async ({ data }) => {
    const res = await client().api.tasks[':taskId'].comments.$get({
      param: { taskId: String(data.taskId) },
    })
    if (res.status !== 200) fail(res, 'コメント')
    return (await res.json()).items
  })
