import { defineMiddleware } from 'hono/handler'
import { errorBody } from '../lib/errors.js'

export type ChaosOptions = {
  delayMs: number
  failureRate: number
  random?: () => number
}

export const chaos = ({ delayMs, failureRate, random = Math.random }: ChaosOptions) =>
  defineMiddleware(async (c, next) => {
    if (delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
    if (failureRate > 0 && random() < failureRate) {
      return c.json(
        errorBody('simulated_failure', 'API_FAILURE_RATE による意図的な失敗です'),
        503,
      )
    }
    await next()
  })
