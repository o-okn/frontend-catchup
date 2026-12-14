import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { json, setupTestApp } from './setup.js'

type TaskView = {
  id: number
  title: string
  status: string
  priority: string
  dueAt: string | null
  assignee: { id: string; name: string } | null
  tags: { id: number; name: string }[]
  updatedAt: string
}
type TaskList = {
  items: TaskView[]
  page: number
  perPage: number
  total: number
  totalPages: number
}

let ctx: Awaited<ReturnType<typeof setupTestApp>>

beforeEach(async () => {
  ctx = await setupTestApp()
})
afterEach(() => ctx.cleanup())

const list = async (projectId: number, query = '') => {
  const res = await ctx.app.request(`/api/projects/${projectId}/tasks${query}`)
  expect(res.status).toBe(200)
  return (await res.json()) as TaskList
}

describe('GET /api/projects/:projectId/tasks', () => {
  it('シードは 2 プロジェクトで 30 件', async () => {
    const [a, b] = await Promise.all([list(1), list(2)])
    expect(a.total + b.total).toBe(30)
  })

  it('ページネーションする', async () => {
    const page1 = await list(1, '?perPage=5&page=1')
    const page4 = await list(1, '?perPage=5&page=4')
    expect(page1.items).toHaveLength(5)
    expect(page1.totalPages).toBe(4)
    expect(page4.items).toHaveLength(1)
    expect(page4.items[0]?.id).not.toBe(page1.items[0]?.id)
  })

  it('ステータスと担当者で絞り込む', async () => {
    const body = await list(1, '?status=doing&assigneeId=user-aoi')
    expect(body.total).toBeGreaterThan(0)
    for (const task of body.items) {
      expect(task.status).toBe('doing')
      expect(task.assignee?.id).toBe('user-aoi')
    }
  })

  it('キーワードでタイトルと本文を探す', async () => {
    const byTitle = await list(1, `?q=${encodeURIComponent('お知らせ')}`)
    expect(byTitle.items.map((t) => t.title)).toEqual(
      expect.arrayContaining(['お知らせ一覧の API を作る', 'お知らせ一覧の画面を作る']),
    )
    const byBody = await list(1, `?q=${encodeURIComponent('Tab で')}`)
    expect(byBody.items.map((t) => t.title)).toEqual([
      'アクセシビリティの確認（キーボード操作）',
    ])
  })

  it('キーワードの % はそのままの文字として探す', async () => {
    const body = await list(1, `?q=${encodeURIComponent('%')}`)
    expect(body.total).toBe(0)
  })

  it('期限で並べると期限なしは最後', async () => {
    for (const order of ['asc', 'desc']) {
      const body = await list(1, `?sort=dueAt&order=${order}&perPage=100`)
      const dues = body.items.map((t) => t.dueAt)
      const firstNull = dues.indexOf(null)
      expect(firstNull).toBeGreaterThan(0)
      expect(dues.slice(firstNull).every((d) => d === null)).toBe(true)
      const dated = dues.slice(0, firstNull) as string[]
      const sorted = [...dated].sort()
      expect(dated).toEqual(order === 'asc' ? sorted : sorted.reverse())
    }
  })

  it('優先度で並べる', async () => {
    const body = await list(1, '?sort=priority&order=desc&perPage=100')
    const rank = { low: 1, medium: 2, high: 3 } as const
    const ranks = body.items.map((t) => rank[t.priority as keyof typeof rank])
    expect(ranks).toEqual([...ranks].sort((a, b) => b - a))
  })

  it('不正なクエリは 400', async () => {
    const res = await ctx.app.request('/api/projects/1/tasks?status=unknown&perPage=1000')
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error.code).toBe('bad_request')
    expect(body.error.issues.map((i: { path: string }) => i.path)).toEqual(
      expect.arrayContaining(['status', 'perPage']),
    )
  })

  it('ないプロジェクトは 404', async () => {
    const res = await ctx.app.request('/api/projects/999/tasks')
    expect(res.status).toBe(404)
  })
})

describe('POST /api/projects/:projectId/tasks', () => {
  it('作成して 201', async () => {
    const res = await ctx.app.request(
      '/api/projects/1/tasks',
      json('POST', {
        title: '  新しいタスク  ',
        priority: 'high',
        dueAt: '2027-02-01',
        assigneeId: 'user-ren',
        tagIds: [1, 1],
      }),
    )
    expect(res.status).toBe(201)
    const task = (await res.json()) as TaskView
    expect(task).toMatchObject({
      title: '新しいタスク',
      status: 'todo',
      priority: 'high',
      dueAt: '2027-02-01',
      assignee: { id: 'user-ren' },
      tags: [{ id: 1, name: 'API' }],
    })
    const detail = await ctx.app.request(`/api/tasks/${task.id}`)
    expect(detail.status).toBe(200)
  })

  it('本文が壊れた JSON なら 400', async () => {
    const res = await ctx.app.request('/api/projects/1/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    })
    expect(res.status).toBe(400)
  })

  it('スキーマに合わなければ 422', async () => {
    const res = await ctx.app.request(
      '/api/projects/1/tasks',
      json('POST', { title: '', status: 'later', dueAt: '2027/02/01' }),
    )
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error.code).toBe('validation_failed')
    expect(body.error.issues.map((i: { path: string }) => i.path)).toEqual(
      expect.arrayContaining(['title', 'status', 'dueAt']),
    )
  })

  it('メンバーでない担当者・別プロジェクトのタグは 422', async () => {
    const res = await ctx.app.request(
      '/api/projects/2/tasks',
      json('POST', { title: 'x', assigneeId: 'user-ren', tagIds: [1] }),
    )
    expect(res.status).toBe(422)
    const body = await res.json()
    expect(body.error.code).toBe('invalid_reference')
    expect(body.error.issues.map((i: { path: string }) => i.path)).toEqual([
      'assigneeId',
      'tagIds',
    ])
  })

  it('ないプロジェクトは 404', async () => {
    const res = await ctx.app.request('/api/projects/999/tasks', json('POST', { title: 'x' }))
    expect(res.status).toBe(404)
  })
})

describe('GET /api/tasks/:taskId', () => {
  it('ないタスクは 404', async () => {
    const res = await ctx.app.request('/api/tasks/999')
    expect(res.status).toBe(404)
  })
})

describe('PATCH /api/tasks/:taskId', () => {
  it('一部の項目だけ更新する', async () => {
    const before = (await (await ctx.app.request('/api/tasks/1')).json()) as TaskView
    const res = await ctx.app.request(
      '/api/tasks/1',
      json('PATCH', { status: 'doing', assigneeId: null, tagIds: [] }),
    )
    expect(res.status).toBe(200)
    const task = (await res.json()) as TaskView
    expect(task).toMatchObject({
      title: before.title,
      status: 'doing',
      assignee: null,
      tags: [],
    })
    expect(new Date(task.updatedAt).getTime()).toBeGreaterThan(
      new Date(before.updatedAt).getTime(),
    )
  })

  it('空の更新は 422', async () => {
    const res = await ctx.app.request('/api/tasks/1', json('PATCH', {}))
    expect(res.status).toBe(422)
  })

  it('メンバーでない担当者は 422', async () => {
    const res = await ctx.app.request(
      '/api/tasks/17',
      json('PATCH', { assigneeId: 'user-ren' }),
    )
    expect(res.status).toBe(422)
  })

  it('ないタスクは 404', async () => {
    const res = await ctx.app.request('/api/tasks/999', json('PATCH', { title: 'x' }))
    expect(res.status).toBe(404)
  })
})

describe('DELETE /api/tasks/:taskId', () => {
  it('削除して 204、コメントも消える', async () => {
    const res = await ctx.app.request('/api/tasks/1', { method: 'DELETE' })
    expect(res.status).toBe(204)
    expect((await ctx.app.request('/api/tasks/1')).status).toBe(404)
    expect((await ctx.app.request('/api/tasks/1/comments')).status).toBe(404)
    const again = await ctx.app.request('/api/tasks/1', { method: 'DELETE' })
    expect(again.status).toBe(404)
  })
})

describe('コメント', () => {
  it('一覧は古い順', async () => {
    const res = await ctx.app.request('/api/tasks/1/comments')
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(body.items.map((c: { body: string }) => c.body)).toEqual([
      '着手しました。',
      '確認します。',
    ])
  })

  it('作成して 201', async () => {
    const res = await ctx.app.request(
      '/api/tasks/1/comments',
      json('POST', { authorId: 'user-ren', body: 'よろしくお願いします' }),
    )
    expect(res.status).toBe(201)
    expect(await res.json()).toMatchObject({
      taskId: 1,
      body: 'よろしくお願いします',
      author: { id: 'user-ren', name: '鈴木 蓮' },
    })
  })

  it('空の本文は 422、メンバーでない投稿者も 422', async () => {
    const empty = await ctx.app.request(
      '/api/tasks/1/comments',
      json('POST', { authorId: 'user-ren', body: '   ' }),
    )
    expect(empty.status).toBe(422)
    const outsider = await ctx.app.request(
      '/api/tasks/17/comments',
      json('POST', { authorId: 'user-ren', body: 'こんにちは' }),
    )
    expect(outsider.status).toBe(422)
  })

  it('ないタスクは 404', async () => {
    const res = await ctx.app.request(
      '/api/tasks/999/comments',
      json('POST', { authorId: 'user-ren', body: 'x' }),
    )
    expect(res.status).toBe(404)
  })
})
