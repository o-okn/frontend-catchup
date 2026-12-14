export default defineEventHandler(async (event) => {
  const res = await apiClient(event).api.projects.$get()
  if (res.status !== 200) return await throwApiError(res)
  return await res.json()
})
