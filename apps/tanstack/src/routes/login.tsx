import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState } from 'react'
import { login } from '#/server/auth'

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
  }),
  head: () => ({ meta: [{ title: 'ログイン（TanStack Start）' }] }),
  component: LoginPage,
})

function LoginPage() {
  const { redirect } = Route.useSearch()
  const router = useRouter()
  const loginFn = useServerFn(login)
  const [error, setError] = useState<string>()
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setPending(true)
    setError(undefined)
    // 前のユーザーの loader の結果がキャッシュに残っていると、別のユーザーで入った直後に一瞬それが出る
    router.clearCache()
    try {
      // 成功するとサーバー関数が redirect を投げ、useServerFn が遷移する。
      // そのときの戻り値は遷移の結果（undefined）で、型の `{ error }` とは違う
      const result = (await loginFn({
        data: {
          email: String(form.get('email')),
          password: String(form.get('password')),
          redirect,
        },
      })) as { error: string } | undefined
      setError(result?.error)
    } catch {
      setError('ログインできませんでした')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-sm p-8">
      <h1 className="mb-4 text-2xl font-bold">ログイン</h1>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">
          メールアドレス
          <input
            type="email"
            name="email"
            required
            autoComplete="username"
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1">
          パスワード
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
        >
          {pending ? 'ログイン中…' : 'ログイン'}
        </button>
      </form>
    </main>
  )
}
