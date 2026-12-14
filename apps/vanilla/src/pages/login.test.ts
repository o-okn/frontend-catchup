import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi } from '../lib/api.ts'
import { session } from '../lib/session.ts'
import { createFakeFetch, deferred, json } from '../test/fake-fetch.ts'
import { loginPage } from './login.ts'

const mount = (handler: () => Response | Promise<Response>, search = '') => {
  const { fetchFn, calls } = createFakeFetch(handler)
  const root = document.createElement('div')
  document.body.append(root)
  const navigate = vi.fn()
  loginPage(createApi('http://localhost:8787', fetchFn))({
    root,
    params: {},
    query: new URLSearchParams(search),
    navigate,
    signal: new AbortController().signal,
  })
  const fill = (email: string, password: string) => {
    root.querySelector<HTMLInputElement>('input[name="email"]')!.value = email
    root.querySelector<HTMLInputElement>('input[name="password"]')!.value = password
    root.querySelector('form')!.requestSubmit()
  }
  return { root, calls, navigate, fill }
}

beforeEach(() => session.set({ user: null }))
afterEach(() => document.body.replaceChildren())

describe('ログイン', () => {
  it('送信中はボタンを無効にし、成功したら next へ送る', async () => {
    const res = deferred<Response>()
    const { root, calls, navigate, fill } = mount(() => res.promise, '?next=%2Fprojects%2F2')
    fill('aoi@example.com', 'password1234')
    expect(root.querySelector('button')?.disabled).toBe(true)
    expect(calls[0]?.url.pathname).toBe('/api/auth/sign-in/email')
    expect(calls[0]?.body).toEqual({ email: 'aoi@example.com', password: 'password1234' })

    res.resolve(json({ user: { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' } }))
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/projects/2', { replace: true }))
    expect(session.get().user?.name).toBe('佐藤 葵')
  })

  it('パスワードが違えばメッセージを出し、入力したメールアドレスは残す', async () => {
    const { root, fill } = mount(() =>
      json({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid email or password' }, 401),
    )
    fill('aoi@example.com', 'wrong')
    await vi.waitFor(() =>
      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        'メールアドレスかパスワードが違います',
      ),
    )
    expect(root.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe(
      'aoi@example.com',
    )
    expect(root.querySelector('button')?.disabled).toBe(false)
  })

  it('next が別のホストを指していたら無視する', async () => {
    const { navigate, fill } = mount(
      () => json({ user: { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' } }),
      '?next=%2F%2Fevil.example',
    )
    fill('aoi@example.com', 'password1234')
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/projects', { replace: true }))
  })
})
