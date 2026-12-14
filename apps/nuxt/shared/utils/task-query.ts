import { taskSortKeys, taskStatuses, type TaskSortKey, type TaskStatus } from 'api/client'

// タスクの一覧の絞り込み・並べ替え・ページ。URL の検索パラメータに持つ。
// 既定値のもの（並べ替えが createdAt、順が desc、1 ページ目）は URL に出さないので undefined
export type TaskQuery = {
  status?: TaskStatus
  assigneeId?: string
  q?: string
  sort?: TaskSortKey
  order?: 'asc'
  page?: number
}

// 1 ページの件数。ページ送りが見えるよう API の既定（20）より少なくする。URL には出さない
export const perPage = 10

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.find((item) => item === value)

// ページの useRoute().query（vue-router の LocationQuery）と、サーバールートの getQuery(event) のどちらも読む。
// 値は文字列・null・配列（?status=a&status=b）のどれか。配列なら先頭を使う。
// 知らない値は捨てて既定に戻す（API に投げて 400 にしない）
export function parseTaskQuery(query: Record<string, unknown>): TaskQuery {
  const get = (key: string) => {
    const raw = query[key]
    const value = Array.isArray(raw) ? raw[0] : raw
    return typeof value === 'string' ? value.trim() || undefined : undefined
  }
  const sort = oneOf(taskSortKeys, get('sort'))
  const page = Number(get('page'))
  return {
    status: oneOf(taskStatuses, get('status')),
    assigneeId: get('assigneeId'),
    q: get('q')?.slice(0, 100),
    sort: sort === 'createdAt' ? undefined : sort,
    order: get('order') === 'asc' ? 'asc' : undefined,
    page: Number.isSafeInteger(page) && page > 1 ? page : undefined,
  }
}

// URL の検索パラメータ（navigateTo・NuxtLink の query、useFetch の query）。undefined の項目は出さない
export function toSearchQuery(query: TaskQuery): Record<string, string> {
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) result[key] = String(value)
  }
  return result
}

// API のクエリ。既定値は API にまかせる
export function toApiQuery(query: TaskQuery) {
  return { ...toSearchQuery(query), perPage: String(perPage) }
}
