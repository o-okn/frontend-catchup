import { taskPriorities, taskStatuses } from 'api/client'
import type { Issue, TaskPriority, TaskStatus } from 'api/client'

export const taskFields = [
  'title',
  'body',
  'status',
  'priority',
  'dueAt',
  'assigneeId',
] as const
export type TaskField = (typeof taskFields)[number]
export type TaskValues = Record<TaskField, string>

// サーバー関数の結果。失敗は例外ではなく値で返し、フォームに出す
export type SaveResult<T> =
  | { ok: true; value: T }
  | {
      ok: false
      message: string
      fieldErrors: Partial<Record<TaskField, string>>
    }

const oneOf = <T extends string>(list: ReadonlyArray<T>, value: string) =>
  list.find((item) => item === value)

// フォームの値を集める。足りない項目は空文字（サーバー関数は RPC として誰からでも呼べるので、形もここで揃える）
export function toTaskValues(input: unknown): TaskValues {
  const source =
    input instanceof FormData
      ? Object.fromEntries(input)
      : typeof input === 'object' && input !== null
        ? (input as Record<string, unknown>)
        : {}
  return Object.fromEntries(
    taskFields.map((name) => {
      const value = source[name]
      return [name, typeof value === 'string' ? value : '']
    }),
  ) as TaskValues
}

// フォームの値を API の本文にする。中身の検証は API に任せる（422 が返る）。空の期限・担当者は null
export function toTaskJson(values: TaskValues) {
  return {
    title: values.title,
    body: values.body,
    status: oneOf<TaskStatus>(taskStatuses, values.status),
    priority: oneOf<TaskPriority>(taskPriorities, values.priority),
    dueAt: values.dueAt || null,
    assigneeId: values.assigneeId || null,
  }
}

// API の 422 の issues を入力欄ごとのエラーにする。入力欄にない path のものは全体のメッセージへ
export function toFieldErrors(issues: Array<Issue> = []) {
  const fieldErrors: Partial<Record<TaskField, string>> = {}
  const others: Array<string> = []
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path)
    if (field) fieldErrors[field] ??= issue.message
    else others.push(issue.message)
  }
  return { fieldErrors, others }
}
