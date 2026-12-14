import { isRedirect } from '@tanstack/react-router'
import { afterEach, expect, test, vi } from 'vitest'

const getCurrentUser = vi.fn()
vi.mock('#/server/auth', () => ({ getCurrentUser, logout: vi.fn() }))

const { Route } = await import('./_authed')

afterEach(() => getCurrentUser.mockReset())

// beforeLoad はルートの引数のうち location しか使わない
function beforeLoad(href: string) {
  const fn = Route.options.beforeLoad as unknown as (ctx: {
    location: { href: string }
  }) => Promise<unknown>
  return fn({ location: { href } })
}

test('未ログインならログイン画面へ、元の URL を redirect に付けて飛ばす', async () => {
  getCurrentUser.mockResolvedValue(null)
  const error = await beforeLoad('/?page=2').catch((e: unknown) => e)
  expect(isRedirect(error)).toBe(true)
  if (!isRedirect(error)) return
  expect(error.options.to).toBe('/login')
  expect(error.options.search).toEqual({ redirect: '/?page=2' })
})

test('ログイン中ならユーザーをルートのコンテキストに入れる', async () => {
  const user = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' }
  getCurrentUser.mockResolvedValue(user)
  expect(await beforeLoad('/')).toEqual({ user })
})
