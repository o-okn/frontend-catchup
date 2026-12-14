export default defineEventHandler(async (event) => {
  const taskId = getRouterParam(event, 'taskId') ?? ''
  const res = await apiClient(event).api.tasks[':taskId'].comments.$get({ param: { taskId } })
  if (res.status !== 200) return await throwApiError(res)
  return await res.json()
})
