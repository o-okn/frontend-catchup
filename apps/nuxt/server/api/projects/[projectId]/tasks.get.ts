// ページの useFetch から ?status=doing&page=2 のような検索パラメータで呼ばれる。
// ページで確かめた値でも、このルートは誰からでも呼べるので、ここでもう一度確かめてから API に渡す
export default defineEventHandler(async (event) => {
  const projectId = getRouterParam(event, 'projectId') ?? ''
  const res = await apiClient(event).api.projects[':projectId'].tasks.$get({
    param: { projectId },
    query: toApiQuery(parseTaskQuery(getQuery(event))),
  })
  if (res.status !== 200) return await throwApiError(res)
  return await res.json()
})
