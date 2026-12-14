import { afterEach, describe, expect, it, vi } from 'vitest'
import { mockNuxtImport, registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import { createError } from 'h3'
import type { RouteLocationNormalized } from 'vue-router'
import App from '~/app.vue'
import LoginPage from '~/pages/login.vue'

const aoi = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' }

const { navigateToMock } = vi.hoisted(() => ({ navigateToMock: vi.fn() }))
mockNuxtImport('navigateTo', () => navigateToMock)

afterEach(() => {
  navigateToMock.mockReset()
  useCurrentUser().value = null
})

describe('ログイン必須のページ', () => {
  it('ログインしていなければ、戻り先を付けてログイン画面へ飛ばす', async () => {
    registerEndpoint('/api/session', { handler: () => null, once: true })
    const auth = (await import('~/middleware/auth')).default
    const to = useRouter().resolve('/?page=2') as RouteLocationNormalized

    await auth(to, to)

    expect(navigateToMock).toHaveBeenCalledWith({ path: '/login', query: { redirect: '/?page=2' } })
  })

  it('ログインしていれば通し、ユーザーを覚える', async () => {
    registerEndpoint('/api/session', { handler: () => aoi, once: true })
    const auth = (await import('~/middleware/auth')).default
    const to = useRouter().resolve('/') as RouteLocationNormalized

    await auth(to, to)

    expect(navigateToMock).not.toHaveBeenCalled()
    expect(useCurrentUser().value).toEqual(aoi)
  })
})

describe('ログイン', () => {
  it('ログインできたら、戻り先へ移る', async () => {
    registerEndpoint('/api/login', { method: 'POST', handler: () => ({ ok: true }), once: true })
    await renderSuspended(LoginPage, { route: '/login?redirect=/%3Fpage%3D2' })

    await fireEvent.update(screen.getByLabelText('メールアドレス'), 'aoi@example.com')
    await fireEvent.update(screen.getByLabelText('パスワード'), 'password1234')
    await fireEvent.click(screen.getByRole('button', { name: 'ログイン' }))

    await waitFor(() => expect(navigateToMock).toHaveBeenCalledWith('/?page=2'))
  })

  it('パスワードが違えば、そう出す', async () => {
    registerEndpoint('/api/login', {
      method: 'POST',
      handler: () => {
        throw createError({ statusCode: 401, message: 'メールアドレスかパスワードが違います' })
      },
      once: true,
    })
    await renderSuspended(LoginPage, { route: '/login' })

    await fireEvent.update(screen.getByLabelText('メールアドレス'), 'aoi@example.com')
    await fireEvent.update(screen.getByLabelText('パスワード'), 'wrong')
    await fireEvent.click(screen.getByRole('button', { name: 'ログイン' }))

    expect((await screen.findByRole('alert')).textContent).toContain('メールアドレスかパスワードが違います')
    expect(navigateToMock).not.toHaveBeenCalled()
  })

  it('外のサイトへは戻さない', async () => {
    registerEndpoint('/api/login', { method: 'POST', handler: () => ({ ok: true }), once: true })
    await renderSuspended(LoginPage, { route: '/login?redirect=//evil.example.com' })

    await fireEvent.update(screen.getByLabelText('メールアドレス'), 'aoi@example.com')
    await fireEvent.update(screen.getByLabelText('パスワード'), 'password1234')
    await fireEvent.click(screen.getByRole('button', { name: 'ログイン' }))

    await waitFor(() => expect(navigateToMock).toHaveBeenCalledWith('/'))
  })
})

describe('ログアウト', () => {
  it('ログアウトしたら、ログイン画面へ移る', async () => {
    let called = false
    registerEndpoint('/api/logout', {
      method: 'POST',
      handler: () => {
        called = true
        return { ok: true }
      },
      once: true,
    })
    useCurrentUser().value = aoi
    registerEndpoint('/api/projects', { handler: () => ({ items: [] }), once: true })
    await renderSuspended(App, { route: false })

    expect(screen.getByText('ログイン中: 佐藤 葵')).toBeDefined()
    await fireEvent.click(screen.getByRole('button', { name: 'ログアウト' }))

    await waitFor(() => expect(navigateToMock).toHaveBeenCalledWith('/login'))
    expect(called).toBe(true)
    expect(useCurrentUser().value).toBeNull()
  })
})
