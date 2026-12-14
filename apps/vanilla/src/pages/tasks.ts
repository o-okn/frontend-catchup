import { taskPriorities, taskStatuses, type TaskPriority } from 'api/client'
import {
  errorMessage,
  isAbortError,
  type Api,
  type Project,
  type Task,
  type TaskPage,
} from '../lib/api.ts'
import { h } from '../lib/dom.ts'
import { reconcileList, setText } from '../lib/list.ts'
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

const taskMeta = (task: Task) =>
  [
    `優先度 ${priorityLabels[task.priority]}`,
    task.assignee?.name ?? '未割り当て',
    task.dueAt && `期限 ${task.dueAt}`,
    task.tags.length > 0 && task.tags.map((tag) => `#${tag.name}`).join(' '),
  ]
    .filter(Boolean)
    .join('・')

const createTaskRow = (task: Task) => {
  const li = h(
    'li',
    { attrs: { 'data-task-id': String(task.id) } },
    h('span', { className: 'status' }),
    h('span', { className: 'title' }),
    h('span', { className: 'meta' }),
  )
  updateTaskRow(li, task)
  return li
}

const updateTaskRow = (li: HTMLElement, task: Task) => {
  const [status, title, meta] = li.children
  if (!status || !title || !meta) return
  status.className = `status status-${task.status}`
  setText(status, statusLabels[task.status])
  setText(title, task.title)
  setText(meta, taskMeta(task))
}

/** `<select>` の選択肢を作り直す。選んでいた値が残っていれば選び直す */
const setOptions = (
  select: HTMLSelectElement,
  options: { value: string; label: string }[],
) => {
  const selected = select.value
  select.replaceChildren(
    ...options.map(({ value, label }) => h('option', { value, textContent: label })),
  )
  if (options.some((o) => o.value === selected)) select.value = selected
}

/**
 * プロジェクトのタスク一覧・絞り込み・作成。
 * 第 2 版: 要素はページを開いたときに 1 度だけ作り、状態が変わったら、
 * 変わった部分の要素だけを直す。タスクの行は `reconcileList` で id ごとに使い回す。
 */
export const tasksPage =
  (api: Api): Page =>
  ({ root, params, query, navigate, signal }) => {
    const projectId = params.projectId ?? ''
    const initialFilters = filtersFromQuery(query)
    const store = createStore<State>({
      project: { status: 'loading' },
      tasks: { status: 'loading' },
      filters: initialFilters,
      creating: false,
      createError: null,
    })

    // ---- データ取得 ----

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

    // 絞り込みを続けて変えたとき、古いリクエストの応答が新しい結果を上書きしないよう、前のものを中断する
    let tasksRequest: AbortController | null = null
    const loadTasks = async () => {
      tasksRequest?.abort()
      const request = new AbortController()
      tasksRequest = request
      const requestSignal = AbortSignal.any([signal, request.signal])
      store.set({ tasks: { status: 'loading' } })
      try {
        const res = await api.client.api.projects[':projectId'].tasks.$get(
          { param: { projectId }, query: filtersToApiQuery(store.get().filters) },
          { init: { signal: requestSignal } },
        )
        if (requestSignal.aborted) return
        if (res.status === 401) return handleUnauthorized(navigate)
        if (res.status !== 200) {
          const message = await errorMessage(res)
          if (!requestSignal.aborted) store.set({ tasks: { status: 'error', message } })
          return
        }
        const data = await res.json()
        if (!requestSignal.aborted) store.set({ tasks: { status: 'ready', data } })
      } catch (error) {
        if (isAbortError(error) || requestSignal.aborted) return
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

    // ---- 要素を 1 度だけ作る ----

    const heading = h('h1')
    const projectStatus = h('div', { attrs: { role: 'status' } })
    const projectRetry = h('button', {
      type: 'button',
      textContent: '再読み込み',
      hidden: true,
      on: { click: () => void loadProject() },
    })

    const statusFilter = h(
      'select',
      {
        name: 'status',
        on: { change: () => setFilters({ status: statusFilter.value as Filters['status'] }) },
      },
      h('option', { value: '', textContent: 'すべて' }),
      ...taskStatuses.map((s) => h('option', { value: s, textContent: statusLabels[s] })),
    )
    statusFilter.value = initialFilters.status

    const assigneeFilter = h('select', {
      name: 'assigneeId',
      on: { change: () => setFilters({ assigneeId: assigneeFilter.value }) },
    })

    let searchTimer: ReturnType<typeof setTimeout> | undefined
    signal.addEventListener('abort', () => clearTimeout(searchTimer))
    const search = h('input', {
      name: 'q',
      type: 'search',
      value: initialFilters.q,
      on: {
        input: () => {
          clearTimeout(searchTimer)
          searchTimer = setTimeout(() => setFilters({ q: search.value }), 300)
        },
      },
    })

    const listStatus = h('p', { attrs: { role: 'status' } })
    const listRetry = h('button', {
      type: 'button',
      textContent: '再読み込み',
      hidden: true,
      on: { click: () => void loadTasks() },
    })
    const list = h('ul', { className: 'tasks' })
    const prevPage = h('button', {
      type: 'button',
      textContent: '前へ',
      on: { click: () => setFilters({ page: store.get().filters.page - 1 }) },
    })
    const pageLabel = h('span')
    const nextPage = h('button', {
      type: 'button',
      textContent: '次へ',
      on: { click: () => setFilters({ page: store.get().filters.page + 1 }) },
    })

    const titleInput = h('input', { name: 'title', required: true, maxLength: 200 })
    const assigneeInput = h('select', { name: 'assigneeId' })
    const createError = h('p', { className: 'error', hidden: true, attrs: { role: 'alert' } })
    const createButton = h('button', { type: 'submit', textContent: '作成' })
    const createForm = h(
      'form',
      { className: 'create' },
      h('h2', { textContent: 'タスクを作る' }),
      h('label', null, 'タイトル', titleInput),
      h(
        'label',
        null,
        '優先度',
        h(
          'select',
          { name: 'priority' },
          ...taskPriorities.map((p) =>
            h('option', { value: p, textContent: priorityLabels[p], selected: p === 'medium' }),
          ),
        ),
      ),
      h('label', null, '担当者', assigneeInput),
      h('label', null, '期限', h('input', { name: 'dueAt', type: 'date' })),
      createError,
      createButton,
    )

    const onCreate = async (event: SubmitEvent) => {
      event.preventDefault()
      // ボタンを disabled にする前に Enter を連打されても、2 回目以降はここで止まる
      if (store.get().creating) return
      const data = new FormData(createForm)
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
        createForm.reset()
        titleInput.focus()
        void loadTasks()
      } catch (error) {
        if (isAbortError(error)) return
        store.set({ creating: false, createError: '通信に失敗しました' })
      }
    }
    createForm.addEventListener('submit', onCreate)

    const body = h(
      'div',
      { hidden: true },
      h(
        'form',
        { className: 'filters', on: { submit: (e: SubmitEvent) => e.preventDefault() } },
        h('label', null, '状態', statusFilter),
        h('label', null, '担当者', assigneeFilter),
        h('label', null, '検索', search),
      ),
      h('section', null, h('div', null, listStatus, listRetry), list),
      h('nav', { className: 'pager' }, prevPage, pageLabel, nextPage),
      createForm,
    )

    root.replaceChildren(
      h('p', null, h('a', { href: '/projects', textContent: '← プロジェクト一覧' })),
      heading,
      h('div', null, projectStatus, projectRetry),
      body,
    )

    // ---- 状態が変わったら、変わった部分だけ直す ----

    const renderProject = ({ project, filters }: State) => {
      projectStatus.className = project.status === 'error' ? 'error' : 'loading'
      setText(
        projectStatus,
        project.status === 'loading' ? '読み込み中…' : project.status === 'error' ? project.message : '',
      )
      projectRetry.hidden = project.status !== 'error'
      body.hidden = project.status !== 'ready'
      if (project.status !== 'ready') return
      setText(heading, project.data.name)
      document.title = `${project.data.name}（vanilla）`
      const members = project.data.members.map((m) => ({ value: m.id, label: m.name }))
      setOptions(assigneeFilter, [{ value: '', label: 'すべて' }, ...members])
      assigneeFilter.value = filters.assigneeId
      setOptions(assigneeInput, [{ value: '', label: '未割り当て' }, ...members])
    }

    const renderTasks = ({ tasks, filters }: State) => {
      list.setAttribute('aria-busy', String(tasks.status === 'loading'))
      listRetry.hidden = tasks.status !== 'error'
      listStatus.className = tasks.status === 'error' ? 'error' : ''
      if (tasks.status === 'loading') {
        // 前の結果は消さずに残し、読み込み中であることだけを出す（画面がちらつかない）
        setText(listStatus, '読み込み中…')
        return
      }
      if (tasks.status === 'error') {
        setText(listStatus, tasks.message)
        reconcileList(list, [], { key: () => 0, create: () => h('li'), update: () => {} })
        return
      }
      const { items, total, page, totalPages } = tasks.data
      setText(listStatus, total === 0 ? '該当するタスクはありません' : `${total} 件`)
      reconcileList(list, items, {
        key: (task) => task.id,
        create: createTaskRow,
        update: updateTaskRow,
      })
      prevPage.disabled = filters.page <= 1
      nextPage.disabled = filters.page >= totalPages
      setText(pageLabel, `${page} / ${Math.max(totalPages, 1)}`)
    }

    const renderCreate = ({ creating, createError: message }: State) => {
      createButton.disabled = creating
      setText(createButton, creating ? '作成中…' : '作成')
      createError.hidden = message === null
      setText(createError, message ?? '')
    }

    const unsubscribe = store.subscribe((state, prev) => {
      if (state.project !== prev.project) renderProject(state)
      if (state.tasks !== prev.tasks || state.filters !== prev.filters) renderTasks(state)
      if (state.creating !== prev.creating || state.createError !== prev.createError) {
        renderCreate(state)
      }
    })
    signal.addEventListener('abort', () => {
      unsubscribe()
      tasksRequest?.abort()
    })

    const initial = store.get()
    renderProject(initial)
    renderTasks(initial)
    renderCreate(initial)
    void loadProject()
    void loadTasks()
  }
