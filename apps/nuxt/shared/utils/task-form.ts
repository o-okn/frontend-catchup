import {
  taskPriorities,
  taskStatuses,
  type Issue,
  type TaskPriority,
  type TaskStatus,
} from 'api/client'

// タスクの作成・編集のフォームの入力欄。ページ（TaskForm.vue）とサーバールートの両方で使う
export const taskFields = ['title', 'body', 'status', 'priority', 'dueAt', 'assigneeId'] as const
export type TaskField = (typeof taskFields)[number]
export type TaskValues = Record<TaskField, string>

// サーバールートが 4xx・5xx の本文として返す失敗。ページは $fetch の例外の data で受ける
export type FormFailure = {
  ok: false
  message: string
  fieldErrors: Partial<Record<TaskField, string>>
}

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.find((item) => item === value)

// サーバールートが受けた本文を、入力欄ごとの文字列にそろえる（サーバールートは誰からでも呼べるので、形を確かめ直す）
export function toTaskValues(input: unknown): TaskValues {
  const record = input && typeof input === 'object' ? (input as Record<string, unknown>) : {}
  return Object.fromEntries(
    taskFields.map((name) => {
      const value = record[name]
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
export function toFieldErrors(issues: Issue[] = []) {
  const fieldErrors: FormFailure['fieldErrors'] = {}
  const others: string[] = []
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path)
    if (field) fieldErrors[field] ??= issue.message
    else others.push(issue.message)
  }
  return { fieldErrors, others }
}

// API の失敗（401 以外）をフォームに出す形にする
export function toFormFailure(status: number, issues?: Issue[]): FormFailure {
  if (status === 422) {
    const { fieldErrors, others } = toFieldErrors(issues)
    return { ok: false, message: ['入力を確かめてください', ...others].join('。'), fieldErrors }
  }
  const message =
    status === 404 || status === 403
      ? '見つかりません（削除されたか、メンバーではありません）'
      : `保存できませんでした（${status}）`
  return { ok: false, message, fieldErrors: {} }
}
