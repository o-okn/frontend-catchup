import type { Api } from './lib/api.ts'
import { h } from './lib/dom.ts'
import { createRouter } from './lib/router.ts'
import { session } from './lib/session.ts'
import { labReactivityPage } from './pages/lab-reactivity.ts'
import { labStylingPage } from './pages/lab-styling.ts'
import { authed } from './pages/layout.ts'
import { loginPage } from './pages/login.ts'
import { notFoundPage } from './pages/not-found.ts'
import { projectsPage } from './pages/projects.ts'
import { tasksPage } from './pages/tasks.ts'

/** ログインの状態を確かめてから、ルーターを動かし始める */
export const startApp = async (root: HTMLElement, api: Api) => {
  const router = createRouter({
    root,
    notFound: notFoundPage,
    routes: [
      { path: '/', page: ({ navigate }) => navigate('/projects', { replace: true }) },
      { path: '/login', page: loginPage(api) },
      { path: '/projects', page: authed(api, projectsPage(api)) },
      { path: '/projects/:projectId', page: authed(api, tasksPage(api)) },
      // API を呼ばない実験のページなので、ログインは要らない（authed で包まない）
      { path: '/lab/reactivity', page: labReactivityPage },
      { path: '/lab/styling', page: labStylingPage },
    ],
  })

  root.replaceChildren(h('p', { className: 'loading', textContent: '読み込み中…' }))
  try {
    session.set({ user: await api.getSession() })
  } catch (error) {
    root.replaceChildren(
      h(
        'p',
        { className: 'error', attrs: { role: 'alert' } },
        `API に接続できません: ${error instanceof Error ? error.message : String(error)}`,
      ),
    )
    return router
  }
  router.start()
  return router
}
