import { hc, type ApplyGlobalResponse } from 'hono/client'
import type { AppType } from './app.js'
import type { ErrorBody } from './lib/errors.js'

export type { AppType } from './app.js'
export type { ErrorBody, ErrorCode, Issue } from './lib/errors.js'
export type { InferRequestType, InferResponseType } from 'hono/client'
export {
  taskPriorities,
  taskSortKeys,
  taskStatuses,
  type TaskPriority,
  type TaskSortKey,
  type TaskStatus,
} from './lib/constants.js'

type AppWithGlobalErrors = ApplyGlobalResponse<
  AppType,
  {
    401: { json: ErrorBody }
    500: { json: ErrorBody }
    503: { json: ErrorBody }
  }
>

// Hono のドキュメントの書き方（型を取るためだけの値）
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const client = hc<AppWithGlobalErrors>('')
export type Client = typeof client

export const createClient = (...args: Parameters<typeof hc>): Client =>
  hc<AppWithGlobalErrors>(...args)
