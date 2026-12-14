// コメントの投稿
export default defineEventHandler(async (event) => {
  const taskId = getRouterParam(event, 'taskId') ?? ''
  const body = await readBody<{ body?: unknown } | null>(event)
  const res = await mutationClient(event).api.tasks[':taskId'].comments.$post({
    param: { taskId },
    json: { body: typeof body?.body === 'string' ? body.body : '' },
  })
  if (res.status !== 201) return await formFailure(event, res)
  return { ok: true as const }
})
