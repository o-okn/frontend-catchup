import { beforeEach, describe, expect, it } from 'vitest'
import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import { fireEvent, screen, waitFor } from '@testing-library/vue'
import { createError } from 'h3'
import { parseId } from '~/utils/parse-id'
import ProjectPage from '~/pages/projects/[projectId].vue'
import TaskListPage from '~/pages/projects/[projectId]/index.vue'
import TaskPage from '~/pages/projects/[projectId]/tasks/[taskId].vue'

const project = {
  id: 1,
  name: 'Web サイトのリニューアル',
  description: '説明 1',
  createdAt: '',
  updatedAt: '',
  members: [
    { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com', role: 'owner' },
    { id: 'user-ren', name: '鈴木 蓮', email: 'ren@example.com', role: 'member' },
  ],
  tags: [],
}
const task = {
  id: 3,
  projectId: 1,
  title: 'トップページのデザイン案',
  body: '本文',
  status: 'doing',
  priority: 'high',
  dueAt: null,
  assignee: { id: 'user-aoi', name: '佐藤 葵' },
  tags: [{ id: 1, name: 'デザイン' }],
  createdAt: '',
  updatedAt: '',
}
// renderSuspended の route で /projects/1 に移ると、ページのミドルウェア（auth）が動く
beforeEach(() => {
  registerEndpoint('/api/session', () => ({ id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' }))
})

const unavailable = () => {
  throw createError({ statusCode: 503, message: '意図的な失敗です' })
}

describe('parseId', () => {
  it.each([
    ['1', 1],
    ['42', 42],
    ['0', null],
    ['-1', null],
    ['1.5', null],
    ['abc', null],
    ['01', null],
    [['1'], null],
  ])('%j → %j', (value, expected) => {
    expect(parseId(value)).toBe(expected)
  })
})

describe('プロジェクトのページ（[projectId].vue）', () => {
  // 子のページ（<NuxtPage />）はここでは描かない
  const options = { route: '/projects/1', global: { stubs: { NuxtPage: true } } }

  it('ヘッダーにプロジェクトの名前とメンバーを出す', async () => {
    registerEndpoint('/api/projects/1', { handler: () => project, once: true })

    await renderSuspended(ProjectPage, options)

    expect(screen.getByRole('heading', { level: 1, name: 'Web サイトのリニューアル' })).toBeDefined()
    expect(screen.getByText('メンバー: 佐藤 葵、鈴木 蓮')).toBeDefined()
  })

  it('API が落ちたら、その場でエラーと「もう一度」を出し、押すと取り直す', async () => {
    // 上のテストと別の ID にする（useFetch のキーは URL から作られ、同じキーのデータはテストの間で残る）
    let up = false
    registerEndpoint('/api/projects/2', () => (up ? { ...project, id: 2 } : unavailable()))

    await renderSuspended(ProjectPage, { ...options, route: '/projects/2' })

    expect(screen.getByRole('alert').textContent).toContain('プロジェクトを読み込めませんでした')
    up = true
    await fireEvent.click(screen.getByRole('button', { name: 'もう一度' }))
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(project.name))
  })
})

describe('タスクの一覧（[projectId]/index.vue）', () => {
  it('タスクの詳細へのリンクを並べる', async () => {
    registerEndpoint('/api/projects/1/tasks', {
      handler: () => ({ items: [task], page: 1, perPage: 20, total: 1, totalPages: 1 }),
      once: true,
    })

    await renderSuspended(TaskListPage, { route: '/projects/1' })

    expect(screen.getByText('タスク（1 件）')).toBeDefined()
    const link = screen.getByRole('link', { name: 'トップページのデザイン案' })
    expect(link.getAttribute('href')).toBe('/projects/1/tasks/3')
    expect(screen.getByText('進行中')).toBeDefined()
  })

  it('20 件を超えたら、先頭だけを出していると知らせる', async () => {
    registerEndpoint('/api/projects/1/tasks', {
      handler: () => ({ items: [task], page: 1, perPage: 20, total: 21, totalPages: 2 }),
      once: true,
    })

    await renderSuspended(TaskListPage, { route: '/projects/1' })

    expect(screen.getByText('先頭の 1 件を表示しています')).toBeDefined()
  })
})

describe('タスクの詳細（tasks/[taskId].vue）', () => {
  it('本文とコメントを出す', async () => {
    registerEndpoint('/api/tasks/3', { handler: () => task, once: true })
    registerEndpoint('/api/tasks/3/comments', {
      handler: () => ({
        items: [{ id: 1, taskId: 3, body: 'いいですね', createdAt: '', author: { id: 'user-ren', name: '鈴木 蓮' } }],
      }),
      once: true,
    })

    await renderSuspended(TaskPage, { route: '/projects/1/tasks/3' })

    expect(screen.getByRole('heading', { name: 'トップページのデザイン案' })).toBeDefined()
    expect(screen.getByText('デザイン')).toBeDefined()
    expect(await screen.findByText('コメント（1 件）')).toBeDefined()
    expect(screen.getByText('いいですね')).toBeDefined()
  })

  it('コメントだけが落ちたら、本文は出したままコメントの所にエラーを出す', async () => {
    registerEndpoint('/api/tasks/3', { handler: () => task, once: true })
    registerEndpoint('/api/tasks/3/comments', { handler: unavailable, once: true })

    await renderSuspended(TaskPage, { route: '/projects/1/tasks/3' })

    expect(screen.getByRole('heading', { name: 'トップページのデザイン案' })).toBeDefined()
    expect((await screen.findByRole('alert')).textContent).toContain('コメントを読み込めませんでした')
  })
})
