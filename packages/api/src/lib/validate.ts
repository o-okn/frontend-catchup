import { zValidator } from '@hono/zod-validator'
import type { ValidationTargets } from 'hono'
import type * as z from 'zod'
import { errorBody } from './errors.js'

export const validate = <
  T extends z.ZodType,
  Target extends keyof ValidationTargets,
>(
  target: Target,
  schema: T,
) =>
  zValidator(target, schema, (result, c) => {
    if (!result.success) {
      const issues = result.error.issues.map((issue) => ({
        path: issue.path.map(String).join('.'),
        message: issue.message,
      }))
      if (target === 'json' || target === 'form') {
        return c.json(
          errorBody('validation_failed', 'リクエストの本文が不正です', issues),
          422,
        )
      }
      return c.json(
        errorBody('bad_request', `${target} が不正です`, issues),
        400,
      )
    }
  })
