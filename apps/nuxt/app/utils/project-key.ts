// プロジェクトのページ（[projectId].vue）の useFetch の key。子のページが useNuxtData で同じデータを読む
export const projectKey = (projectId: number | null): string => `project:${projectId}`
