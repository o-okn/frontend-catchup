import { taskSortKeys, taskStatuses } from 'api/client'
import type { TaskSortKey, TaskStatus } from 'api/client'

// タスクの一覧の絞り込み・並べ替え・ページ。URL の検索パラメータに持つ。
// 既定値のもの（並べ替えが createdAt、順が desc、1 ページ目）は URL に出さないので undefined
export type TaskSearch = {
  status?: TaskStatus
  assigneeId?: string
  q?: string
  sort?: TaskSortKey
  order?: 'asc'
  page?: number
}

// 1 ページの件数。ページ送りが見えるよう API の既定（20）より少なくする。URL には出さない
export const perPage = 10

const oneOf = <T extends string>(list: ReadonlyArray<T>, value: unknown) =>
  list.find((item) => item === value)

// `?q=404` は JSON として読まれて数の 404 で届く（JS なしの GET のフォームや手で書いた URL）。文字列に戻す
const text = (value: unknown) =>
  typeof value === 'string' ||
  typeof value === 'number' ||
  typeof value === 'boolean'
    ? String(value).trim() || undefined
    : undefined

// ルートの validateSearch に渡す。TanStack Router は URL の検索パラメータを JSON として読むので、
// `?page=2` は数の 2、`?q=abc` は文字列で届く（手で書いた URL では型が違うこともある）。
// 知らない値は捨てて既定に戻す（API に投げて 400 にしない）
export function validateTaskSearch(
  search: Record<string, unknown>,
): TaskSearch {
  const sort = oneOf(taskSortKeys, search.sort)
  const page = Number(search.page)
  return {
    status: oneOf(taskStatuses, search.status),
    assigneeId: text(search.assigneeId),
    q: text(search.q)?.slice(0, 100),
    sort: sort === 'createdAt' ? undefined : sort,
    order: search.order === 'asc' ? 'asc' : undefined,
    page: Number.isInteger(page) && page > 1 ? page : undefined,
  }
}

// API のクエリ。既定値は API にまかせる
export function toApiQuery(search: TaskSearch) {
  return {
    status: search.status,
    assigneeId: search.assigneeId,
    q: search.q,
    sort: search.sort,
    order: search.order,
    page: search.page === undefined ? undefined : String(search.page),
    perPage: String(perPage),
  }
}
