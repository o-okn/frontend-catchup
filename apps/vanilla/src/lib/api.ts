import { createClient, type Client, type ErrorBody, type InferResponseType } from 'api/client'

export const defaultApiUrl = 'http://localhost:8787'

/** Better Auth の `get-session` が返す `user`（Hono の型の外なので手で書く） */
export type User = { id: string; name: string; email: string }

type ProjectsEndpoint = Client['api']['projects']
export type ProjectSummary = InferResponseType<ProjectsEndpoint['$get'], 200>['items'][number]
export type Project = InferResponseType<ProjectsEndpoint[':projectId']['$get'], 200>
export type TaskPage = InferResponseType<ProjectsEndpoint[':projectId']['tasks']['$get'], 200>
export type Task = TaskPage['items'][number]

export type SignInResult = { ok: true; user: User } | { ok: false; message: string }

export type Api = ReturnType<typeof createApi>

/**
 * API の入口。`fetch` を差し替えられるようにしておき、テストでは偽物を渡す。
 * API は別 Origin（:8787）なので、すべてのリクエストに `credentials: 'include'` を付ける。
 */
export const createApi = (
  baseUrl: string,
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
) => {
  const client = createClient(baseUrl, {
    fetch: fetchFn,
    init: { credentials: 'include' },
  })
  const auth = (path: string, init: RequestInit = {}) =>
    fetchFn(`${baseUrl}/api/auth/${path}`, { credentials: 'include', ...init })

  return {
    client,
    getSession: async (): Promise<User | null> => {
      const res = await auth('get-session')
      if (!res.ok) throw new Error(`ログインの状態を確かめられませんでした（${res.status}）`)
      const body = (await res.json()) as { user: User } | null
      return body?.user ?? null
    },
    signIn: async (email: string, password: string): Promise<SignInResult> => {
      const res = await auth('sign-in/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      if (res.ok) {
        const body = (await res.json()) as { user: User }
        return { ok: true, user: body.user }
      }
      if (res.status === 401) {
        return { ok: false, message: 'メールアドレスかパスワードが違います' }
      }
      return { ok: false, message: `ログインできませんでした（${res.status}）` }
    },
    signOut: async (): Promise<void> => {
      const res = await auth('sign-out', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      })
      if (!res.ok) throw new Error(`ログアウトできませんでした（${res.status}）`)
    },
  }
}

/** API のエラーの本文 `{ error: { message } }` から、画面に出す文を作る（403・404 の文も API が返す） */
export const errorMessage = async (res: Response): Promise<string> => {
  try {
    const body = (await res.json()) as Partial<ErrorBody>
    if (body.error?.message) return `${body.error.message}（${res.status}）`
  } catch {
    // 本文が JSON でなければステータスだけ出す
  }
  return `読み込みに失敗しました（${res.status}）`
}

export const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError'
