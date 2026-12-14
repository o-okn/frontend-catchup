import type { Api } from '../lib/api.ts'
import { h } from '../lib/dom.ts'
import type { Page } from '../lib/router.ts'
import { session } from '../lib/session.ts'

/**
 * ログインが要るページを包む。未ログインならログイン画面へ送り、
 * ログイン中ならヘッダー（ユーザー名とログアウト）を描いてから中身を `<main>` に描く。
 */
export const authed =
  (api: Api, page: Page): Page =>
  (ctx) => {
    const user = session.get().user
    if (!user) {
      const next = window.location.pathname + window.location.search
      ctx.navigate(`/login?next=${encodeURIComponent(next)}`, { replace: true })
      return
    }

    const logout = h('button', {
      type: 'button',
      textContent: 'ログアウト',
      on: {
        click: async () => {
          logout.disabled = true
          try {
            await api.signOut()
            session.set({ user: null })
            ctx.navigate('/login')
          } catch (error) {
            logout.disabled = false
            window.alert(error instanceof Error ? error.message : String(error))
          }
        },
      },
    })
    const main = h('main')
    ctx.root.replaceChildren(
      h(
        'header',
        null,
        h('a', { href: '/projects', className: 'brand', textContent: 'タスク管理' }),
        h('span', { className: 'user', textContent: `ログイン中: ${user.name}` }),
        logout,
      ),
      main,
    )
    page({ ...ctx, root: main })
  }

/** 401 が返ってきたら、セッションが切れたとみなしてログイン画面へ送る */
export const handleUnauthorized = (navigate: (to: string) => void) => {
  session.set({ user: null })
  const next = window.location.pathname + window.location.search
  navigate(`/login?next=${encodeURIComponent(next)}`)
}
