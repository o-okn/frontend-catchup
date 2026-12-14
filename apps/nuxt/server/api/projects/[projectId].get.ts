export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, 'projectId') ?? ''
  const res = await apiClient(event).api.projects[':projectId'].$get({ param: { projectId } })
  if (res.status !== 200) return await throwApiError(res)
  return await res.json()
})
