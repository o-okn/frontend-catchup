import { taskPriorities, taskStatuses, type TaskPriority } from 'api/client'
import {
  errorMessage,
  isAbortError,
  type Api,
  type Project,
  type TaskPage,
} from '../lib/api.ts'
import { h } from '../lib/dom.ts'
import type { Load } from '../lib/load.ts'
import type { Page } from '../lib/router.ts'
import { createStore } from '../lib/store.ts'
import { handleUnauthorized } from './layout.ts'
import {
  filtersFromQuery,
  filtersToApiQuery,
  filtersToQuery,
  statusLabels,
  type Filters,
} from './tasks-filters.ts'

type State = {
  project: Load<Project>
  tasks: Load<TaskPage>
  filters: Filters
  creating: boolean
  createError: string | null
}

const priorityLabels: Record<TaskPriority, string> = { low: '低', medium: '中', high: '高' }

/**
 * プロジェクトのタスク一覧・絞り込み・作成。
 * 第 1 版: 状態が変わるたびに、ページ全体を作り直す。
 */
export const tasksPage =
  (api: Api): Page =>
  ({ root, params, query, navigate, signal }) => {
    const projectId = params.projectId ?? ''
    const store = createStore<State>({
      project: { status: 'loading' },
      tasks: { status: 'loading' },
      filters: filtersFromQuery(query),
      creating: false,
      createError: null,
    })

    const loadProject = async () => {
      store.set({ project: { status: 'loading' } })
      try {
        const res = await api.client.api.projects[':projectId'].$get(
          { param: { projectId } },
          { init: { signal } },
        )
        if (res.status === 401) return handleUnauthorized(navigate)
        if (res.status !== 200) {
          store.set({ project: { status: 'error', message: await errorMessage(res) } })
          return
        }
        store.set({ project: { status: 'ready', data: await res.json() } })
      } catch (error) {
        if (isAbortError(error)) return
        store.set({ project: { status: 'error', message: '通信に失敗しました' } })
      }
    }

    const loadTasks = async () => {
      store.set({ tasks: { status: 'loading' } })
      try {
        const res = await api.client.api.projects[':projectId'].tasks.$get(
          { param: { projectId }, query: filtersToApiQuery(store.get().filters) },
          { init: { signal } },
        )
        if (res.status === 401) return handleUnauthorized(navigate)
        if (res.status !== 200) {
          store.set({ tasks: { status: 'error', message: await errorMessage(res) } })
          return
        }
        store.set({ tasks: { status: 'ready', data: await res.json() } })
      } catch (error) {
        if (isAbortError(error)) return
        store.set({ tasks: { status: 'error', message: '通信に失敗しました' } })
      }
    }

    const setFilters = (patch: Partial<Filters>) => {
      const filters = { ...store.get().filters, page: 1, ...patch }
      store.set({ filters })
      const search = filtersToQuery(filters).toString()
      window.history.replaceState(null, '', `${window.location.pathname}${search && `?${search}`}`)
      void loadTasks()
    }

    let searchTimer: ReturnType<typeof setTimeout> | undefined
    signal.addEventListener('abort', () => clearTimeout(searchTimer))

    const onCreate = async (event: SubmitEvent) => {
      event.preventDefault()
      if (store.get().creating) return
      const form = event.currentTarget as HTMLFormElement
      const data = new FormData(form)
      store.set({ creating: true, createError: null })
      try {
        const res = await api.client.api.projects[':projectId'].tasks.$post(
          {
            param: { projectId },
            json: {
              title: String(data.get('title') ?? ''),
              priority: String(data.get('priority') ?? 'medium') as TaskPriority,
              assigneeId: String(data.get('assigneeId') ?? '') || null,
              dueAt: String(data.get('dueAt') ?? '') || null,
            },
          },
          { init: { signal } },
        )
        if (res.status === 401) return handleUnauthorized(navigate)
        if (res.status !== 201) {
          store.set({ creating: false, createError: await errorMessage(res) })
          return
        }
        store.set({ creating: false })
        void loadTasks()
      } catch (error) {
        if (isAbortError(error)) return
        store.set({ creating: false, createError: '通信に失敗しました' })
      }
    }

    const render = (state: State) => {
      const { project, tasks, filters } = state
      if (project.status !== 'ready') {
        root.replaceChildren(
          project.status === 'loading'
            ? h('p', { className: 'loading', textContent: '読み込み中…', attrs: { role: 'status' } })
            : h(
                'div',
                { className: 'error', attrs: { role: 'alert' } },
                project.message,
                h('button', { type: 'button', textContent: '再読み込み', on: { click: loadProject } }),
              ),
        )
        return
      }
      const members = project.data.members
      root.replaceChildren(
        h('p', null, h('a', { href: '/projects', textContent: '← プロジェクト一覧' })),
        h('h1', { textContent: project.data.name }),
        h(
          'form',
          { className: 'filters', on: { submit: (e: SubmitEvent) => e.preventDefault() } },
          h(
            'label',
            null,
            '状態',
            h(
              'select',
              {
                name: 'status',
                on: { change: (e) => setFilters({ status: (e.currentTarget as HTMLSelectElement).value as Filters['status'] }) },
              },
              h('option', { value: '', textContent: 'すべて', selected: filters.status === '' }),
              ...taskStatuses.map((s) =>
                h('option', { value: s, textContent: statusLabels[s], selected: filters.status === s }),
              ),
            ),
          ),
          h(
            'label',
            null,
            '担当者',
            h(
              'select',
              {
                name: 'assigneeId',
                on: { change: (e) => setFilters({ assigneeId: (e.currentTarget as HTMLSelectElement).value }) },
              },
              h('option', { value: '', textContent: 'すべて', selected: filters.assigneeId === '' }),
              ...members.map((m) =>
                h('option', { value: m.id, textContent: m.name, selected: filters.assigneeId === m.id }),
              ),
            ),
          ),
          h(
            'label',
            null,
            '検索',
            h('input', {
              name: 'q',
              type: 'search',
              value: filters.q,
              on: {
                input: (e) => {
                  const q = (e.currentTarget as HTMLInputElement).value
                  clearTimeout(searchTimer)
                  searchTimer = setTimeout(() => setFilters({ q }), 300)
                },
              },
            }),
          ),
        ),
        tasks.status === 'loading'
          ? h('p', { className: 'loading', textContent: '読み込み中…', attrs: { role: 'status' } })
          : tasks.status === 'error'
            ? h(
                'div',
                { className: 'error', attrs: { role: 'alert' } },
                tasks.message,
                h('button', { type: 'button', textContent: '再読み込み', on: { click: loadTasks } }),
              )
            : h(
                'section',
                null,
                h('p', { textContent: `${tasks.data.total} 件` }),
                h(
                  'ul',
                  { className: 'tasks' },
                  ...tasks.data.items.map((task) =>
                    h(
                      'li',
                      null,
                      h('span', { className: `status status-${task.status}`, textContent: statusLabels[task.status] }),
                      h('span', { className: 'title', textContent: task.title }),
                      h('span', { className: 'meta', textContent: `優先度 ${priorityLabels[task.priority]}・${task.assignee?.name ?? '未割り当て'}${task.dueAt ? `・期限 ${task.dueAt}` : ''}` }),
                    ),
                  ),
                ),
                h(
                  'nav',
                  { className: 'pager' },
                  h('button', { type: 'button', textContent: '前へ', disabled: filters.page <= 1, on: { click: () => setFilters({ page: filters.page - 1 }) } }),
                  `${tasks.data.page} / ${Math.max(tasks.data.totalPages, 1)}`,
                  h('button', { type: 'button', textContent: '次へ', disabled: filters.page >= tasks.data.totalPages, on: { click: () => setFilters({ page: filters.page + 1 }) } }),
                ),
              ),
        h(
          'form',
          { className: 'create', on: { submit: onCreate } },
          h('h2', { textContent: 'タスクを作る' }),
          h('label', null, 'タイトル', h('input', { name: 'title', required: true, maxLength: 200 })),
          h(
            'label',
            null,
            '優先度',
            h('select', { name: 'priority' }, ...taskPriorities.map((p) => h('option', { value: p, textContent: priorityLabels[p], selected: p === 'medium' }))),
          ),
          h(
            'label',
            null,
            '担当者',
            h('select', { name: 'assigneeId' }, h('option', { value: '', textContent: '未割り当て' }), ...members.map((m) => h('option', { value: m.id, textContent: m.name }))),
          ),
          h('label', null, '期限', h('input', { name: 'dueAt', type: 'date' })),
          state.createError && h('p', { className: 'error', textContent: state.createError, attrs: { role: 'alert' } }),
          h('button', { type: 'submit', disabled: state.creating, textContent: state.creating ? '作成中…' : '作成' }),
        ),
      )
    }

    const unsubscribe = store.subscribe(render)
    signal.addEventListener('abort', unsubscribe)
    render(store.get())
    void loadProject()
    void loadTasks()
  }
