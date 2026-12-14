import { taskStatuses, type TaskStatus } from 'api/client'

/** 絞り込みの条件。URL の検索パラメータと 1 対 1 に対応させる */
export type Filters = {
  status: TaskStatus | ''
  assigneeId: string
  q: string
  page: number
}

export const statusLabels: Record<TaskStatus, string> = {
  todo: '未着手',
  doing: '進行中',
  done: '完了',
}

const isStatus = (value: string): value is TaskStatus =>
  (taskStatuses as readonly string[]).includes(value)

export const filtersFromQuery = (query: URLSearchParams): Filters => {
  const status = query.get('status') ?? ''
  const page = Number(query.get('page') ?? '1')
  return {
    status: isStatus(status) ? status : '',
    assigneeId: query.get('assigneeId') ?? '',
    q: query.get('q') ?? '',
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  }
}

/** 既定値のものは URL に載せない */
export const filtersToQuery = (filters: Filters): URLSearchParams => {
  const query = new URLSearchParams()
  if (filters.status) query.set('status', filters.status)
  if (filters.assigneeId) query.set('assigneeId', filters.assigneeId)
  if (filters.q) query.set('q', filters.q)
  if (filters.page > 1) query.set('page', String(filters.page))
  return query
}

/** API のクエリ。空のものは送らない */
export const filtersToApiQuery = (filters: Filters) => ({
  ...(filters.status && { status: filters.status }),
  ...(filters.assigneeId && { assigneeId: filters.assigneeId }),
  ...(filters.q.trim() && { q: filters.q.trim() }),
  page: String(filters.page),
})
