import { errorMessage, isAbortError, type Api, type ProjectSummary } from '../lib/api.ts'
import { h } from '../lib/dom.ts'
import type { Load } from '../lib/load.ts'
import type { Page } from '../lib/router.ts'
import { createStore } from '../lib/store.ts'
import { handleUnauthorized } from './layout.ts'

type State = { projects: Load<ProjectSummary[]> }

/** プロジェクトの一覧。状態が変わるたびに全部作り直す */
export const projectsPage =
  (api: Api): Page =>
  ({ root, navigate, signal }) => {
    const store = createStore<State>({ projects: { status: 'loading' } })

    const load = async () => {
      store.set({ projects: { status: 'loading' } })
      try {
        const res = await api.client.api.projects.$get(undefined, { init: { signal } })
        if (res.status === 401) return handleUnauthorized(navigate)
        if (res.status !== 200) {
          store.set({ projects: { status: 'error', message: await errorMessage(res) } })
          return
        }
        const { items } = await res.json()
        store.set({ projects: { status: 'ready', data: items } })
      } catch (error) {
        if (isAbortError(error)) return
        store.set({ projects: { status: 'error', message: '通信に失敗しました' } })
      }
    }

    const render = ({ projects }: State) => {
      root.replaceChildren(
        h('h1', { textContent: 'プロジェクト' }),
        projects.status === 'loading'
          ? h('p', { className: 'loading', textContent: '読み込み中…', attrs: { role: 'status' } })
          : projects.status === 'error'
            ? h(
                'div',
                { className: 'error', attrs: { role: 'alert' } },
                projects.message,
                h('button', { type: 'button', textContent: '再読み込み', on: { click: load } }),
              )
            : projects.data.length === 0
              ? h('p', { textContent: 'メンバーになっているプロジェクトはありません' })
              : h(
                  'ul',
                  { className: 'projects' },
                  ...projects.data.map((project) =>
                    h(
                      'li',
                      null,
                      h('a', { href: `/projects/${project.id}`, textContent: project.name }),
                      project.description && h('p', { textContent: project.description }),
                    ),
                  ),
                ),
      )
    }

    const unsubscribe = store.subscribe(render)
    signal.addEventListener('abort', unsubscribe)
    render(store.get())
    void load()
  }
