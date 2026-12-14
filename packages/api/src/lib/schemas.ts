import * as z from 'zod'
import { taskPriorities, taskSortKeys, taskStatuses } from './constants.js'

const id = z.coerce.number().int().positive()

export const projectParam = z.object({ projectId: id })
export const taskParam = z.object({ taskId: id })

export const taskListQuery = z.object({
  status: z.enum(taskStatuses).optional(),
  assigneeId: z.string().min(1).optional(),
  q: z.string().trim().max(100).optional(),
  sort: z.enum(taskSortKeys).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  perPage: z.coerce.number().int().min(1).max(100).default(20),
})

const title = z.string().trim().min(1).max(200)
const body = z.string().max(10_000)
const dueAt = z.iso.date().nullable()
const assigneeId = z.string().min(1).nullable()
const tagIds = z.array(z.number().int().positive()).max(20)

export const createTaskBody = z.object({
  title,
  body: body.default(''),
  status: z.enum(taskStatuses).default('todo'),
  priority: z.enum(taskPriorities).default('medium'),
  dueAt: dueAt.default(null),
  assigneeId: assigneeId.default(null),
  tagIds: tagIds.default([]),
})

export const updateTaskBody = z
  .object({
    title: title.optional(),
    body: body.optional(),
    status: z.enum(taskStatuses).optional(),
    priority: z.enum(taskPriorities).optional(),
    dueAt: dueAt.optional(),
    assigneeId: assigneeId.optional(),
    tagIds: tagIds.optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: '更新する項目を 1 つ以上指定してください',
  })

export const createCommentBody = z.object({
  authorId: z.string().min(1),
  body: z.string().trim().min(1).max(5_000),
})
