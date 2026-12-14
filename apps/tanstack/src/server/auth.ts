import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import {
  appendResponseHeader,
  getRequestHeader,
} from '@tanstack/react-start/server'
import { apiUrl } from '#/lib/api'
import { safeRedirect } from '#/lib/redirect'

export type User = { id: string; name: string; email: string }

// ブラウザから来たリクエストの Cookie ヘッダーを、そのまま API に転送する
function requestCookie(): string {
  return getRequestHeader('cookie') ?? ''
}

// Better Auth は Origin を確かめる。ブラウザがサーバー関数への POST に付けた Origin を
// そのまま渡し、許可するかは API（WEB_ORIGINS）に決めさせる
function browserOrigin(): Record<string, string> {
  const origin = getRequestHeader('origin')
  return origin ? { Origin: origin } : {}
}

// ログイン中のユーザー。いなければ null。SSR でもブラウザでの遷移でも、beforeLoad から呼ばれる
export const getCurrentUser = createServerFn({ method: 'GET' }).handler(
  async (): Promise<User | null> => {
    const res = await fetch(`${apiUrl()}/api/auth/get-session`, {
      headers: { cookie: requestCookie() },
    })
    if (!res.ok) {
      throw new Error(`ログインの状態を確かめられませんでした（${res.status}）`)
    }
    const body = (await res.json()) as { user: User } | null
    if (!body) return null
    const { id, name, email } = body.user
    return { id, name, email }
  },
)

type LoginInput = { email: string; password: string; redirect?: string }

export const login = createServerFn({ method: 'POST' })
  .validator((data: LoginInput): LoginInput => {
    if (typeof data.email !== 'string' || typeof data.password !== 'string') {
      throw new Error('メールアドレスとパスワードが要ります')
    }
    return {
      email: data.email,
      password: data.password,
      redirect: safeRedirect(data.redirect),
    }
  })
  .handler(async ({ data }) => {
    const res = await fetch(`${apiUrl()}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...browserOrigin() },
      body: JSON.stringify({ email: data.email, password: data.password }),
    })
    if (res.status === 401) {
      return { error: 'メールアドレスかパスワードが違います' }
    }
    if (!res.ok) {
      return { error: `ログインできませんでした（${res.status}）` }
    }
    // API の Set-Cookie を、そのままブラウザへの応答に書き写す
    appendResponseHeader('set-cookie', res.headers.getSetCookie())
    throw redirect({ href: data.redirect })
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  const res = await fetch(`${apiUrl()}/api/auth/sign-out`, {
    method: 'POST',
    headers: { cookie: requestCookie(), ...browserOrigin() },
  })
  if (!res.ok) {
    throw new Error(`ログアウトできませんでした（${res.status}）`)
  }
  appendResponseHeader('set-cookie', res.headers.getSetCookie())
  throw redirect({ to: '/login' })
})
