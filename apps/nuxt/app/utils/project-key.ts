// プロジェクトのページ（[projectId].vue）の useFetch の key。子のページが useNuxtData で同じデータを読む
export const projectKey = (projectId: number | null): string => `project:${projectId}`

// タスクの詳細・コメントの useFetch の key。書いた後に refreshNuxtData(key) でそのデータだけを取り直す
export const taskKey = (taskId: number | null): string => `task:${taskId}`
export const commentsKey = (taskId: number | null): string => `comments:${taskId}`
