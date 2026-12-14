import { taskStatuses } from 'api/client'

// タスクの編集とステータスの変更。{ status } だけなら、ステータスだけを変える
export default defineEventHandler(async (event) => {
  const taskId = getRouterParam(event, 'taskId') ?? ''
  const body = await readBody<Record<string, unknown> | null>(event)
  const keys = Object.keys(body ?? {})
  let json
  if (keys.length === 1 && keys[0] === 'status') {
    const status = taskStatuses.find((value) => value === body?.status)
    if (!status) throw createError({ statusCode: 400, message: 'ステータスが不正です' })
    json = { status }
  } else {
    json = toTaskJson(toTaskValues(body))
  }
  const res = await mutationClient(event).api.tasks[':taskId'].$patch({ param: { taskId }, json })
  if (res.status !== 200) return await formFailure(event, res)
  return { ok: true as const }
})
