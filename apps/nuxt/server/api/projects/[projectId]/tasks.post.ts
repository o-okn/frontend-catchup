// タスクの作成。ページは $fetch で呼ぶ。本文はフォームの値（文字列）で受け、形を確かめ直してから API に渡す
export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, 'projectId') ?? ''
  const values = toTaskValues(await readBody(event))
  const res = await mutationClient(event).api.projects[':projectId'].tasks.$post({
    param: { projectId },
    json: toTaskJson(values),
  })
  if (res.status !== 201) return await formFailure(event, res)
  const task = await res.json()
  setResponseStatus(event, 201)
  return { ok: true as const, id: task.id, projectId: task.projectId }
})
