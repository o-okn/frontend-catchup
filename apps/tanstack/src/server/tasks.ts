import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { getRequestHeader } from '@tanstack/react-start/server'
import { createClient, taskStatuses } from 'api/client'
import type { ErrorBody, TaskStatus } from 'api/client'
import { apiUrl } from '#/lib/api'
import { toFieldErrors, toTaskJson, toTaskValues } from '#/lib/task-form'
import type { SaveResult, TaskValues } from '#/lib/task-form'

// 書き込みのサーバー関数（POST）。ログインと権限は API が確かめる（Cookie を転送する）。
// ブラウザが付けた Origin も API に渡し、知らない Origin からの変更は API にも断らせる
function client() {
  const origin = getRequestHeader('origin')
  return createClient(apiUrl(), {
    headers: {
      cookie: getRequestHeader('cookie') ?? '',
      ...(origin ? { Origin: origin } : {}),
    },
  })
}

function checkId(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Error('ID が不正です')
  }
  return value
}

// 401 はログイン画面へ（useServerFn が遷移する）。それ以外の失敗は値で返す
async function failure(res: {
  status: number
  json: () => Promise<unknown>
}): Promise<SaveResult<never>> {
  if (res.status === 401) throw redirect({ to: '/login' })
  if (res.status === 422) {
    const body = (await res.json()) as ErrorBody
    const { fieldErrors, others } = toFieldErrors(body.error.issues)
    return {
      ok: false,
      message: ['入力を確かめてください', ...others].join('。'),
      fieldErrors,
    }
  }
  if (res.status === 404 || res.status === 403) {
    return {
      ok: false,
      message: '見つかりません（削除されたか、メンバーではありません）',
      fieldErrors: {},
    }
  }
  return {
    ok: false,
    message: `保存できませんでした（${res.status}）`,
    fieldErrors: {},
  }
}

type Saved = { id: number; projectId: number }

export const createTask = createServerFn({ method: 'POST' })
  .validator((data: { projectId: number; values: TaskValues }) => ({
    projectId: checkId(data.projectId),
    values: toTaskValues(data.values),
  }))
  .handler(async ({ data }): Promise<SaveResult<Saved>> => {
    const res = await client().api.projects[':projectId'].tasks.$post({
      param: { projectId: String(data.projectId) },
      json: toTaskJson(data.values),
    })
    if (res.status !== 201) return failure(res)
    const task = await res.json()
    return { ok: true, value: { id: task.id, projectId: task.projectId } }
  })

export const updateTask = createServerFn({ method: 'POST' })
  .validator((data: { taskId: number; values: TaskValues }) => ({
    taskId: checkId(data.taskId),
    values: toTaskValues(data.values),
  }))
  .handler(async ({ data }): Promise<SaveResult<Saved>> => {
    const res = await client().api.tasks[':taskId'].$patch({
      param: { taskId: String(data.taskId) },
      json: toTaskJson(data.values),
    })
    if (res.status !== 200) return failure(res)
    const task = await res.json()
    return { ok: true, value: { id: task.id, projectId: task.projectId } }
  })

export const changeStatus = createServerFn({ method: 'POST' })
  .validator((data: { taskId: number; status: TaskStatus }) => {
    const status = taskStatuses.find((s) => s === data.status)
    if (!status) throw new Error('ステータスが不正です')
    return { taskId: checkId(data.taskId), status }
  })
  .handler(async ({ data }): Promise<SaveResult<null>> => {
    const res = await client().api.tasks[':taskId'].$patch({
      param: { taskId: String(data.taskId) },
      json: { status: data.status },
    })
    if (res.status !== 200) return failure(res)
    return { ok: true, value: null }
  })

export const postComment = createServerFn({ method: 'POST' })
  .validator((data: { taskId: number; body: string }) => {
    if (typeof data.body !== 'string') throw new Error('本文が要ります')
    return { taskId: checkId(data.taskId), body: data.body }
  })
  .handler(async ({ data }): Promise<SaveResult<null>> => {
    const res = await client().api.tasks[':taskId'].comments.$post({
      param: { taskId: String(data.taskId) },
      json: { body: data.body },
    })
    if (res.status !== 201) return failure(res)
    return { ok: true, value: null }
  })
