import { Hono } from 'hono'
import { tasks, taskTags } from '../db/schema.js'
import { errorBody, notMember } from '../lib/errors.js'
import { createTaskBody, projectParam, taskListQuery } from '../lib/schemas.js'
import { validate } from '../lib/validate.js'
import {
  checkProjectAccess,
  findProject,
  listProjectsForUser,
} from '../queries/projects.js'
import { checkTaskReferences, findTask, listTasks } from '../queries/tasks.js'
import type { AppEnv } from '../types.js'

const projectNotFound = () =>
  errorBody('not_found', 'プロジェクトが見つかりません')

export const projectRoutes = new Hono<AppEnv>()
  .get('/', async (c) => {
    const items = await listProjectsForUser(c.var.db, c.var.user.id)
    return c.json({ items }, 200)
  })
  .get('/:projectId', validate('param', projectParam), async (c) => {
    const { projectId } = c.req.valid('param')
    const access = await checkProjectAccess(c.var.db, projectId, c.var.user.id)
    if (access === 'not_found') return c.json(projectNotFound(), 404)
    if (access === 'forbidden') return c.json(notMember(), 403)
    const project = await findProject(c.var.db, projectId)
    if (!project) return c.json(projectNotFound(), 404)
    return c.json(project, 200)
  })
  .get(
    '/:projectId/tasks',
    validate('param', projectParam),
    validate('query', taskListQuery),
    async (c) => {
      const { projectId } = c.req.valid('param')
      const access = await checkProjectAccess(c.var.db, projectId, c.var.user.id)
      if (access === 'not_found') return c.json(projectNotFound(), 404)
      if (access === 'forbidden') return c.json(notMember(), 403)
      const result = await listTasks(c.var.db, projectId, c.req.valid('query'))
      return c.json(result, 200)
    },
  )
  .post(
    '/:projectId/tasks',
    validate('param', projectParam),
    validate('json', createTaskBody),
    async (c) => {
      const db = c.var.db
      const { projectId } = c.req.valid('param')
      const access = await checkProjectAccess(db, projectId, c.var.user.id)
      if (access === 'not_found') return c.json(projectNotFound(), 404)
      if (access === 'forbidden') return c.json(notMember(), 403)
      const { tagIds, ...input } = c.req.valid('json')
      const issues = await checkTaskReferences(db, projectId, {
        assigneeId: input.assigneeId,
        tagIds,
      })
      if (issues.length > 0) {
        return c.json(
          errorBody('invalid_reference', '参照先が不正です', issues),
          422,
        )
      }

      const taskId = await db.transaction(async (tx) => {
        const [created] = await tx
          .insert(tasks)
          .values({ ...input, projectId })
          .returning({ id: tasks.id })
        if (!created) throw new Error('タスクを作成できませんでした')
        const uniqueTagIds = [...new Set(tagIds)]
        if (uniqueTagIds.length > 0) {
          await tx
            .insert(taskTags)
            .values(uniqueTagIds.map((tagId) => ({ taskId: created.id, tagId })))
        }
        return created.id
      })

      const task = await findTask(db, taskId)
      if (!task) throw new Error('作成したタスクを読み出せませんでした')
      return c.json(task, 201)
    },
  )
