import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  or,
  sql,
  type SQL,
} from 'drizzle-orm'
import type * as z from 'zod'
import type { Db } from '../db/client.js'
import { tags, tasks, taskTags, users } from '../db/schema.js'
import type { Issue } from '../lib/errors.js'
import type { taskListQuery } from '../lib/schemas.js'
import { isProjectMember } from './projects.js'

type TaskListQuery = z.output<typeof taskListQuery>

const taskColumns = {
  id: tasks.id,
  projectId: tasks.projectId,
  title: tasks.title,
  body: tasks.body,
  status: tasks.status,
  priority: tasks.priority,
  dueAt: tasks.dueAt,
  assigneeId: tasks.assigneeId,
  assigneeName: users.name,
  createdAt: tasks.createdAt,
  updatedAt: tasks.updatedAt,
}

const selectTaskRows = (db: Db) =>
  db
    .select(taskColumns)
    .from(tasks)
    .leftJoin(users, eq(users.id, tasks.assigneeId))

type TaskRow = Awaited<ReturnType<typeof selectTaskRows>>[number]

const toTaskViews = async (db: Db, rows: TaskRow[]) => {
  const ids = rows.map((row) => row.id)
  const tagRows =
    ids.length === 0
      ? []
      : await db
          .select({ taskId: taskTags.taskId, id: tags.id, name: tags.name })
          .from(taskTags)
          .innerJoin(tags, eq(tags.id, taskTags.tagId))
          .where(inArray(taskTags.taskId, ids))
          .orderBy(asc(tags.name))

  return rows.map(({ assigneeId, assigneeName, ...task }) => ({
    ...task,
    assignee:
      assigneeId !== null && assigneeName !== null
        ? { id: assigneeId, name: assigneeName }
        : null,
    tags: tagRows
      .filter((tag) => tag.taskId === task.id)
      .map(({ id, name }) => ({ id, name })),
  }))
}

export type TaskView = Awaited<ReturnType<typeof toTaskViews>>[number]

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (ch) => `\\${ch}`)

const priorityRank = sql`case ${tasks.priority} when 'low' then 1 when 'medium' then 2 when 'high' then 3 end`

const orderBy = (sort: TaskListQuery['sort'], order: TaskListQuery['order']): SQL[] => {
  const dir = order === 'asc' ? asc : desc
  const tieBreak = dir(tasks.id)
  switch (sort) {
    case 'dueAt':
      return [asc(sql`${tasks.dueAt} is null`), dir(tasks.dueAt), tieBreak]
    case 'priority':
      return [dir(priorityRank), tieBreak]
    case 'title':
      return [dir(tasks.title), tieBreak]
    case 'updatedAt':
      return [dir(tasks.updatedAt), tieBreak]
    case 'createdAt':
      return [dir(tasks.createdAt), tieBreak]
  }
}

export const listTasks = async (db: Db, projectId: number, query: TaskListQuery) => {
  const conditions: SQL[] = [eq(tasks.projectId, projectId)]
  if (query.status) conditions.push(eq(tasks.status, query.status))
  if (query.assigneeId) conditions.push(eq(tasks.assigneeId, query.assigneeId))
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`
    const keyword = or(
      sql`${tasks.title} like ${pattern} escape '\\'`,
      sql`${tasks.body} like ${pattern} escape '\\'`,
    )
    if (keyword) conditions.push(keyword)
  }
  const where = and(...conditions)

  const [totalRow] = await db.select({ total: count() }).from(tasks).where(where)
  const total = totalRow?.total ?? 0

  const rows = await selectTaskRows(db)
    .where(where)
    .orderBy(...orderBy(query.sort, query.order))
    .limit(query.perPage)
    .offset((query.page - 1) * query.perPage)

  return {
    items: await toTaskViews(db, rows),
    page: query.page,
    perPage: query.perPage,
    total,
    totalPages: Math.ceil(total / query.perPage),
  }
}

export const findTask = async (db: Db, taskId: number) => {
  const rows = await selectTaskRows(db).where(eq(tasks.id, taskId))
  const [view] = await toTaskViews(db, rows)
  return view
}

export const findTaskProjectId = async (db: Db, taskId: number) => {
  const [row] = await db
    .select({ projectId: tasks.projectId })
    .from(tasks)
    .where(eq(tasks.id, taskId))
  return row?.projectId
}

export const checkTaskReferences = async (
  db: Db,
  projectId: number,
  refs: { assigneeId?: string | null; tagIds?: number[] },
): Promise<Issue[]> => {
  const issues: Issue[] = []
  if (refs.assigneeId != null && !(await isProjectMember(db, projectId, refs.assigneeId))) {
    issues.push({
      path: 'assigneeId',
      message: '担当者はこのプロジェクトのメンバーから選んでください',
    })
  }
  if (refs.tagIds && refs.tagIds.length > 0) {
    const unique = [...new Set(refs.tagIds)]
    const found = await db
      .select({ id: tags.id })
      .from(tags)
      .where(and(eq(tags.projectId, projectId), inArray(tags.id, unique)))
    if (found.length !== unique.length) {
      issues.push({
        path: 'tagIds',
        message: 'このプロジェクトにないタグが含まれています',
      })
    }
  }
  return issues
}
