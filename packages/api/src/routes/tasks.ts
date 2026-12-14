import { asc, eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { comments, tasks, taskTags, users } from '../db/schema.js'
import { errorBody } from '../lib/errors.js'
import { createCommentBody, taskParam, updateTaskBody } from '../lib/schemas.js'
import { validate } from '../lib/validate.js'
import { isProjectMember } from '../queries/projects.js'
import {
  checkTaskReferences,
  findTask,
  findTaskProjectId,
} from '../queries/tasks.js'
import type { AppEnv } from '../types.js'

const taskNotFound = () => errorBody('not_found', 'タスクが見つかりません')

export const taskRoutes = new Hono<AppEnv>()
  .get('/:taskId', validate('param', taskParam), async (c) => {
    const { taskId } = c.req.valid('param')
    const task = await findTask(c.var.db, taskId)
    if (!task) return c.json(taskNotFound(), 404)
    return c.json(task, 200)
  })
  .patch(
    '/:taskId',
    validate('param', taskParam),
    validate('json', updateTaskBody),
    async (c) => {
      const db = c.var.db
      const { taskId } = c.req.valid('param')
      const projectId = await findTaskProjectId(db, taskId)
      if (projectId === undefined) return c.json(taskNotFound(), 404)

      const { tagIds, ...fields } = c.req.valid('json')
      const issues = await checkTaskReferences(db, projectId, {
        assigneeId: fields.assigneeId,
        tagIds,
      })
      if (issues.length > 0) {
        return c.json(
          errorBody('invalid_reference', '参照先が不正です', issues),
          422,
        )
      }

      await db.transaction(async (tx) => {
        await tx
          .update(tasks)
          .set({ ...fields, updatedAt: new Date() })
          .where(eq(tasks.id, taskId))
        if (tagIds !== undefined) {
          await tx.delete(taskTags).where(eq(taskTags.taskId, taskId))
          const uniqueTagIds = [...new Set(tagIds)]
          if (uniqueTagIds.length > 0) {
            await tx
              .insert(taskTags)
              .values(uniqueTagIds.map((tagId) => ({ taskId, tagId })))
          }
        }
      })

      const task = await findTask(db, taskId)
      if (!task) return c.json(taskNotFound(), 404)
      return c.json(task, 200)
    },
  )
  .delete('/:taskId', validate('param', taskParam), async (c) => {
    const { taskId } = c.req.valid('param')
    const deleted = await c.var.db
      .delete(tasks)
      .where(eq(tasks.id, taskId))
      .returning({ id: tasks.id })
    if (deleted.length === 0) return c.json(taskNotFound(), 404)
    return c.body(null, 204)
  })
  .get('/:taskId/comments', validate('param', taskParam), async (c) => {
    const db = c.var.db
    const { taskId } = c.req.valid('param')
    if ((await findTaskProjectId(db, taskId)) === undefined) {
      return c.json(taskNotFound(), 404)
    }
    const items = await db
      .select({
        id: comments.id,
        taskId: comments.taskId,
        body: comments.body,
        createdAt: comments.createdAt,
        author: { id: users.id, name: users.name },
      })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.authorId))
      .where(eq(comments.taskId, taskId))
      .orderBy(asc(comments.createdAt), asc(comments.id))
    return c.json({ items }, 200)
  })
  .post(
    '/:taskId/comments',
    validate('param', taskParam),
    validate('json', createCommentBody),
    async (c) => {
      const db = c.var.db
      const { taskId } = c.req.valid('param')
      const projectId = await findTaskProjectId(db, taskId)
      if (projectId === undefined) return c.json(taskNotFound(), 404)

      const input = c.req.valid('json')
      if (!(await isProjectMember(db, projectId, input.authorId))) {
        return c.json(
          errorBody('invalid_reference', '参照先が不正です', [
            {
              path: 'authorId',
              message: 'コメントの投稿者はこのプロジェクトのメンバーから選んでください',
            },
          ]),
          422,
        )
      }

      const [created] = await db
        .insert(comments)
        .values({ taskId, ...input })
        .returning()
      if (!created) throw new Error('コメントを作成できませんでした')
      const [author] = await db
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(eq(users.id, created.authorId))
      if (!author) throw new Error('コメントの投稿者を読み出せませんでした')
      return c.json(
        {
          id: created.id,
          taskId: created.taskId,
          body: created.body,
          createdAt: created.createdAt,
          author,
        },
        201,
      )
    },
  )
