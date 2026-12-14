import type { Api } from '../lib/api.ts'
import { h } from '../lib/dom.ts'
import type { Page } from '../lib/router.ts'
import { session } from '../lib/session.ts'
import { createStore } from '../lib/store.ts'

type State = {
  email: string
  password: string
  submitting: boolean
  error: string | null
}

/** `?next=` は同じアプリの中のパスだけを受け付ける（`//evil.example` などに飛ばさない） */
const safeNext = (next: string | null) =>
  next && next.startsWith('/') && !next.startsWith('//') ? next : '/projects'

/**
 * ログイン画面。状態が変わるたびに画面を全部作り直す（`replaceChildren`）。
 * 作り直すと入力欄も新しい要素になるので、入力中の値は状態に入れておかないと消える。
 */
export const loginPage =
  (api: Api): Page =>
  ({ root, query, navigate, signal }) => {
    if (session.get().user) {
      navigate(safeNext(query.get('next')), { replace: true })
      return
    }

    const store = createStore<State>({
      email: '',
      password: '',
      submitting: false,
      error: null,
    })

    const onSubmit = async (event: SubmitEvent) => {
      event.preventDefault()
      if (store.get().submitting) return
      const form = new FormData(event.currentTarget as HTMLFormElement)
      const email = String(form.get('email') ?? '')
      const password = String(form.get('password') ?? '')
      store.set({ email, password, submitting: true, error: null })
      try {
        const result = await api.signIn(email, password)
        if (signal.aborted) return
        if (result.ok) {
          session.set({ user: result.user })
          navigate(safeNext(query.get('next')), { replace: true })
          return
        }
        store.set({ submitting: false, error: result.message })
      } catch (error) {
        if (signal.aborted) return
        store.set({
          submitting: false,
          error: `ログインできませんでした: ${error instanceof Error ? error.message : String(error)}`,
        })
      }
    }

    const render = (state: State) => {
      root.replaceChildren(
        h(
          'main',
          { className: 'login' },
          h('h1', { textContent: 'ログイン' }),
          h(
            'form',
            { on: { submit: onSubmit } },
            h(
              'label',
              null,
              'メールアドレス',
              h('input', {
                name: 'email',
                type: 'email',
                required: true,
                autocomplete: 'username',
                value: state.email,
              }),
            ),
            h(
              'label',
              null,
              'パスワード',
              h('input', {
                name: 'password',
                type: 'password',
                required: true,
                autocomplete: 'current-password',
                value: state.password,
              }),
            ),
            state.error &&
              h('p', { className: 'error', textContent: state.error, attrs: { role: 'alert' } }),
            h('button', {
              type: 'submit',
              disabled: state.submitting,
              textContent: state.submitting ? 'ログイン中…' : 'ログイン',
            }),
          ),
          h('p', {
            className: 'hint',
            textContent: '開発用: aoi@example.com / password1234',
          }),
        ),
      )
    }

    const unsubscribe = store.subscribe(render)
    signal.addEventListener('abort', unsubscribe)
    render(store.get())
  }
