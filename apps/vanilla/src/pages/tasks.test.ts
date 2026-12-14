import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApi, type TaskPage } from '../lib/api.ts'
import { session } from '../lib/session.ts'
import { createFakeFetch, deferred, json, type Call } from '../test/fake-fetch.ts'
import { project, task, taskPage } from '../test/fixtures.ts'
import { tasksPage } from './tasks.ts'

const API = 'http://localhost:8787'

type Handler = (call: Call) => Response | Promise<Response>

const mount = (handler: Handler, search = '') => {
  window.history.replaceState(null, '', `/projects/1${search}`)
  const { fetchFn, calls } = createFakeFetch(handler)
  const root = document.createElement('main')
  document.body.append(root)
  const controller = new AbortController()
  const navigate = vi.fn()
  tasksPage(createApi(API, fetchFn))({
    root,
    params: { projectId: '1' },
    query: new URLSearchParams(search),
    navigate,
    signal: controller.signal,
  })
  const q = <E extends Element = HTMLElement>(selector: string) => {
    const el = root.querySelector<E>(selector)
    if (!el) throw new Error(`${selector} がありません`)
    return el
  }
  const rows = () => [...root.querySelectorAll<HTMLElement>('ul.tasks li')]
  const titles = () => rows().map((li) => li.querySelector('.title')?.textContent)
  const taskCalls = () => calls.filter((c) => c.url.pathname === '/api/projects/1/tasks')
  return { root, calls, taskCalls, navigate, controller, q, rows, titles }
}

/** プロジェクトは成功、タスクは `tasks` が返す */
const routes =
  (tasks: (call: Call) => Response | Promise<Response>): Handler =>
  (call) => {
    if (call.url.pathname === '/api/projects/1') return json(project)
    if (call.url.pathname === '/api/projects/1/tasks') return tasks(call)
    return json({ error: { code: 'not_found', message: 'ない' } }, 404)
  }

const change = (el: HTMLSelectElement, value: string) => {
  el.value = value
  el.dispatchEvent(new Event('change', { bubbles: true }))
}

beforeEach(() => {
  session.set({ user: { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' } })
})

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('タスクの一覧', () => {
  it('読み込み中を出し、届いたら行を描く。credentials を付けて呼ぶ', async () => {
    const pending = deferred<Response>()
    const { q, titles, calls } = mount(routes(() => pending.promise))
    await vi.waitFor(() => expect(q('h1').textContent).toBe(project.name))
    expect(q('section [role="status"]').textContent).toBe('読み込み中…')

    pending.resolve(json(taskPage([task(1), task(2, { title: '<b>太字</b>' })])))
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1', '<b>太字</b>']))
    expect(q('section [role="status"]').textContent).toBe('2 件')
    expect(q('ul.tasks').querySelector('b')).toBeNull()
    expect(calls.every((c) => c.credentials === 'include')).toBe(true)
  })

  it('URL の検索パラメータを絞り込みの初期値にする', async () => {
    const { q, taskCalls } = mount(
      routes(() => json(taskPage([]))),
      '?status=doing&q=%E7%94%BB%E9%9D%A2',
    )
    await vi.waitFor(() => expect(taskCalls()).toHaveLength(1))
    expect(taskCalls()[0]?.url.searchParams.get('status')).toBe('doing')
    expect(taskCalls()[0]?.url.searchParams.get('q')).toBe('画面')
    expect(q<HTMLSelectElement>('select[name="status"]').value).toBe('doing')
    expect(q<HTMLInputElement>('input[name="q"]').value).toBe('画面')
  })

  it('絞り込みを変えると API と URL に反映し、同じタスクの行は使い回す', async () => {
    const { q, rows, titles, taskCalls } = mount(
      routes((call) =>
        call.url.searchParams.get('status') === 'doing'
          ? json(taskPage([task(2, { status: 'doing', title: 'タスク 2（進行中）' })]))
          : json(taskPage([task(1), task(2)])),
      ),
    )
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1', 'タスク 2']))
    const row2 = rows()[1]

    change(q('select[name="status"]'), 'doing')
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 2（進行中）']))
    expect(rows()[0]).toBe(row2)
    expect(taskCalls().at(-1)?.url.searchParams.get('status')).toBe('doing')
    expect(window.location.search).toBe('?status=doing')
  })

  it('検索の入力中に一覧が描き直されても、入力欄はそのまま（フォーカスと値が残る）', async () => {
    vi.useFakeTimers()
    const { q, titles, taskCalls } = mount(
      routes((call) =>
        json(taskPage(call.url.searchParams.get('q') ? [task(3, { title: '画面を作る' })] : [task(1)])),
      ),
    )
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1']))
    const input = q<HTMLInputElement>('input[name="q"]')
    input.focus()
    input.value = '画面'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(taskCalls()).toHaveLength(1)

    await vi.advanceTimersByTimeAsync(300)
    await vi.waitFor(() => expect(titles()).toEqual(['画面を作る']))
    expect(taskCalls().at(-1)?.url.searchParams.get('q')).toBe('画面')
    expect(q('input[name="q"]')).toBe(input)
    expect(document.activeElement).toBe(input)
  })

  it('古いリクエストの応答が後から届いても、新しい結果を上書きしない', async () => {
    const slow = deferred<Response>()
    const { q, titles } = mount(
      routes((call) => {
        const status = call.url.searchParams.get('status')
        if (status === 'todo') return slow.promise
        if (status === 'done') return json(taskPage([task(9, { title: '完了したもの' })]))
        return json(taskPage([task(1)]))
      }),
    )
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1']))
    change(q('select[name="status"]'), 'todo')
    change(q('select[name="status"]'), 'done')
    await vi.waitFor(() => expect(titles()).toEqual(['完了したもの']))

    slow.resolve(json(taskPage([task(5, { title: '古い結果' })])))
    await new Promise((r) => setTimeout(r, 0))
    expect(titles()).toEqual(['完了したもの'])
  })

  it('失敗したらメッセージと再読み込みのボタンを出し、押すと読み直す', async () => {
    let fail = true
    const { q, titles } = mount(
      routes(() =>
        fail
          ? json({ error: { code: 'simulated_failure', message: '一時的に失敗しました' } }, 503)
          : json(taskPage([task(1)])),
      ),
    )
    await vi.waitFor(() =>
      expect(q('section [role="status"]').textContent).toBe('一時的に失敗しました（503）'),
    )
    const retry = q<HTMLButtonElement>('section button')
    expect(retry.hidden).toBe(false)

    fail = false
    retry.click()
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1']))
    expect(retry.hidden).toBe(true)
  })

  it('メンバーでないプロジェクトは 403 のメッセージを出し、中身を隠す', async () => {
    const { q, root } = mount(() =>
      json({ error: { code: 'forbidden', message: 'このプロジェクトのメンバーではありません' } }, 403),
    )
    await vi.waitFor(() =>
      expect(root.textContent).toContain('このプロジェクトのメンバーではありません（403）'),
    )
    expect(q<HTMLFormElement>('form.create').closest<HTMLElement>('[hidden]')).not.toBeNull()
  })

  it('401 ならログイン画面へ送る', async () => {
    const { navigate } = mount(() =>
      json({ error: { code: 'unauthorized', message: 'ログインしてください' } }, 401),
    )
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith(`/login?next=${encodeURIComponent('/projects/1')}`),
    )
    expect(session.get().user).toBeNull()
  })
})

describe('タスクの作成', () => {
  it('送信中はボタンを無効にし、続けて送信しても 1 回しか POST しない。終わったら一覧を読み直す', async () => {
    const created = deferred<Response>()
    let list: TaskPage = taskPage([task(1)])
    const { q, calls, titles } = mount(
      routes((call) => (call.method === 'POST' ? created.promise : json(list))),
    )
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1']))

    const form = q<HTMLFormElement>('form.create')
    q<HTMLInputElement>('input[name="title"]').value = '新しいタスク'
    change(q('form.create select[name="assigneeId"]'), 'user-ren')
    form.requestSubmit()
    form.requestSubmit()
    const button = q<HTMLButtonElement>('form.create button[type="submit"]')
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe('作成中…')

    const posts = () => calls.filter((c) => c.method === 'POST')
    expect(posts()).toHaveLength(1)
    expect(posts()[0]?.body).toEqual({
      title: '新しいタスク',
      priority: 'medium',
      assigneeId: 'user-ren',
      dueAt: null,
    })

    list = taskPage([task(2, { title: '新しいタスク' }), task(1)])
    created.resolve(json(task(2, { title: '新しいタスク' }), 201))
    await vi.waitFor(() => expect(titles()).toEqual(['新しいタスク', 'タスク 1']))
    expect(button.disabled).toBe(false)
    expect(q<HTMLInputElement>('input[name="title"]').value).toBe('')
  })

  it('一覧を読み直しても、作成フォームに入力中の値は消えない', async () => {
    const { q, titles } = mount(
      routes((call) =>
        json(taskPage(call.url.searchParams.get('status') === 'done' ? [] : [task(1)])),
      ),
    )
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1']))
    const title = q<HTMLInputElement>('input[name="title"]')
    title.value = '書きかけ'
    change(q('select[name="status"]'), 'done')
    await vi.waitFor(() => expect(titles()).toEqual([]))
    expect(q<HTMLInputElement>('input[name="title"]')).toBe(title)
    expect(title.value).toBe('書きかけ')
  })

  it('422 なら API のメッセージを出す', async () => {
    const { q, root, titles } = mount(
      routes((call) =>
        call.method === 'POST'
          ? json({ error: { code: 'invalid_reference', message: '参照先が不正です' } }, 422)
          : json(taskPage([task(1)])),
      ),
    )
    await vi.waitFor(() => expect(titles()).toEqual(['タスク 1']))
    q<HTMLInputElement>('input[name="title"]').value = 'x'
    q<HTMLFormElement>('form.create').requestSubmit()
    await vi.waitFor(() => expect(root.textContent).toContain('参照先が不正です（422）'))
    expect(q<HTMLButtonElement>('form.create button[type="submit"]').disabled).toBe(false)
  })
})
