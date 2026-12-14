import { beforeEach, describe, expect, it } from 'vitest'
import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import TaskForm from '~/components/TaskForm.vue'
import TaskPage from '~/pages/projects/[projectId]/tasks/[taskId]/index.vue'

const members = [
  { id: 'user-aoi', name: '佐藤 葵' },
  { id: 'user-ren', name: '鈴木 蓮' },
]
const task = {
  id: 3,
  projectId: 1,
  title: 'トップページのデザイン案',
  body: '本文',
  status: 'doing',
  priority: 'high',
  dueAt: null,
  assignee: { id: 'user-aoi', name: '佐藤 葵' },
  tags: [],
  createdAt: '',
  updatedAt: '',
}

// registerEndpoint のハンドラが受けるのは h3 v1 のイベント。アプリから import できる h3（v2）の readBody・setResponseStatus は
// 使えないので、Web の Request から本文を読み、Node の応答にステータスを書く
type MockEvent = { web?: { request?: Request }; node: { res: { statusCode: number } } }
const readBody = async (event: unknown) => await (event as MockEvent).web?.request?.json()
const setResponseStatus = (event: unknown, status: number) => {
  ;(event as MockEvent).node.res.statusCode = status
}

beforeEach(() => {
  registerEndpoint('/api/session', () => ({ id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' }))
})

describe('フォームの値と API の本文（shared/utils/task-form.ts）', () => {
  it('知らない選択肢は送らず、空の期限・担当者は null にする', () => {
    const values = toTaskValues({ title: 'a', body: 'b', status: 'archived', priority: 'high', dueAt: '', assigneeId: '', extra: 1 })
    expect(toTaskJson(values)).toEqual({
      title: 'a',
      body: 'b',
      status: undefined,
      priority: 'high',
      dueAt: null,
      assigneeId: null,
    })
  })

  it('文字列でない値は空にそろえる（サーバールートは誰からでも呼べる）', () => {
    expect(toTaskValues({ title: 1, dueAt: ['2026-01-01'] })).toEqual({
      title: '',
      body: '',
      status: '',
      priority: '',
      dueAt: '',
      assigneeId: '',
    })
    expect(toTaskValues(null).title).toBe('')
  })

  it('422 の issues を入力欄ごとに振り分け、入力欄にないものは全体のメッセージに入れる', () => {
    expect(
      toFormFailure(422, [
        { path: 'title', message: 'Too small' },
        { path: 'title', message: '2 つ目は捨てる' },
        { path: 'tagIds.0', message: 'タグが不正です' },
      ]),
    ).toEqual({ ok: false, message: '入力を確かめてください。タグが不正です', fieldErrors: { title: 'Too small' } })
  })

  it('403・404 は「見つかりません」、それ以外はステータスを出す', () => {
    expect(toFormFailure(403).message).toBe('見つかりません（削除されたか、メンバーではありません）')
    expect(toFormFailure(404).message).toBe('見つかりません（削除されたか、メンバーではありません）')
    expect(toFormFailure(503).message).toBe('保存できませんでした（503）')
  })
})

describe('タスクのフォーム（TaskForm.vue）', () => {
  it('422 なら入力欄の横にエラーを出し、打った値を残す', async () => {
    let received: unknown
    registerEndpoint('/api/projects/1/tasks', {
      method: 'POST',
      handler: async (event) => {
        received = await readBody(event)
        setResponseStatus(event, 422)
        return toFormFailure(422, [{ path: 'title', message: 'Too small' }])
      },
      once: true,
    })

    await renderSuspended(TaskForm, { props: { projectId: 1, members } })
    await fireEvent.update(screen.getByLabelText('タイトル'), ' ')
    await fireEvent.update(screen.getByLabelText('本文'), '残る本文')
    await fireEvent.update(screen.getByLabelText('担当者'), 'user-ren')
    await fireEvent.click(screen.getByRole('button', { name: '作成' }))

    expect((await screen.findByRole('alert')).textContent).toBe('入力を確かめてください')
    const title = screen.getByLabelText('タイトル')
    expect(title.getAttribute('aria-invalid')).toBe('true')
    expect(title.getAttribute('aria-describedby')).toBe('title-error')
    expect(document.getElementById('title-error')?.textContent).toBe('Too small')
    expect((screen.getByLabelText('本文') as HTMLTextAreaElement).value).toBe('残る本文')
    expect(received).toMatchObject({ title: ' ', body: '残る本文', status: 'todo', priority: 'medium', assigneeId: 'user-ren' })
    expect(screen.getByRole('button', { name: '作成' })).toBeDefined()
  })

  it('編集では今の値を初期値にし、ボタンは「保存」', async () => {
    await renderSuspended(TaskForm, { props: { projectId: 1, members, task } })
    expect((screen.getByLabelText('タイトル') as HTMLInputElement).value).toBe('トップページのデザイン案')
    expect((screen.getByLabelText('担当者') as HTMLSelectElement).value).toBe('user-aoi')
    expect(screen.getByRole('button', { name: '保存' })).toBeDefined()
    expect(screen.getByRole('link', { name: 'やめる' }).getAttribute('href')).toBe('/projects/1/tasks/3')
  })
})

describe('タスクの詳細のステータスとコメント', () => {
  const detail = (status: string) => ({ ...task, status })

  it('編集へのリンクを出し、ステータスを押したら PATCH してから詳細を取り直す', async () => {
    let current = 'doing'
    let patched: unknown
    registerEndpoint('/api/tasks/3', { method: 'GET', handler: () => detail(current) })
    registerEndpoint('/api/tasks/3', {
      method: 'PATCH',
      handler: async (event) => {
        patched = await readBody(event)
        current = 'done'
        return { ok: true }
      },
      once: true,
    })
    registerEndpoint('/api/tasks/3/comments', () => ({ items: [] }))

    await renderSuspended(TaskPage, { route: '/projects/1/tasks/3' })
    expect(screen.getByRole('link', { name: '編集' }).getAttribute('href')).toBe('/projects/1/tasks/3/edit')
    expect(screen.getByRole('button', { name: '進行中にする' }).hasAttribute('disabled')).toBe(true)

    await fireEvent.click(screen.getByRole('button', { name: '完了にする' }))
    // 送っている間は全部押せない
    expect(screen.getByRole('button', { name: '未着手にする' }).hasAttribute('disabled')).toBe(true)
    await waitFor(() => expect(screen.getByRole('button', { name: '完了にする' }).getAttribute('aria-pressed')).toBe('true'))
    await waitFor(() => expect(screen.getByRole('button', { name: '未着手にする' }).hasAttribute('disabled')).toBe(false))
    expect(patched).toEqual({ status: 'done' })
  })

  it('ステータスの変更に失敗したら元の値に戻し、エラーを出す', async () => {
    registerEndpoint('/api/tasks/3', { method: 'GET', handler: () => detail('doing') })
    registerEndpoint('/api/tasks/3', {
      method: 'PATCH',
      handler: (event) => {
        setResponseStatus(event, 503)
        return toFormFailure(503)
      },
      once: true,
    })
    registerEndpoint('/api/tasks/3/comments', () => ({ items: [] }))

    await renderSuspended(TaskPage, { route: '/projects/1/tasks/3' })
    await fireEvent.click(screen.getByRole('button', { name: '完了にする' }))

    expect((await screen.findByRole('alert')).textContent).toBe('保存できませんでした（503）')
    expect(screen.getByRole('button', { name: '進行中にする' }).getAttribute('aria-pressed')).toBe('true')
  })

  it('コメントの投稿に失敗したら、送った文を入力欄に戻す', async () => {
    registerEndpoint('/api/tasks/3', { method: 'GET', handler: () => detail('doing') })
    registerEndpoint('/api/tasks/3/comments', { method: 'GET', handler: () => ({ items: [] }) })
    registerEndpoint('/api/tasks/3/comments', {
      method: 'POST',
      handler: (event) => {
        setResponseStatus(event, 422)
        return toFormFailure(422, [{ path: 'body', message: 'Too small' }])
      },
      once: true,
    })

    await renderSuspended(TaskPage, { route: '/projects/1/tasks/3' })
    await screen.findByText('コメント（0 件）')
    await fireEvent.update(screen.getByLabelText('コメント'), '  ')
    await fireEvent.click(screen.getByRole('button', { name: '投稿' }))

    expect((await screen.findByRole('alert')).textContent?.trim()).toBe('コメントを確かめてください（Too small）')
    expect((screen.getByLabelText('コメント') as HTMLTextAreaElement).value).toBe('  ')
  })
})
