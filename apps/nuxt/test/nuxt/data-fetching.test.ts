import { beforeEach, describe, expect, it } from 'vitest'
import { registerEndpoint, renderSuspended } from '@nuxt/test-utils/runtime'
import { screen } from '@testing-library/vue'
import TaskListPage from '~/pages/projects/[projectId]/index.vue'

const task = (id: number) => ({
  id,
  projectId: 1,
  title: `タスク ${id}`,
  body: '',
  status: 'doing',
  priority: 'high',
  dueAt: '2026-01-31',
  assignee: { id: 'user-ren', name: '鈴木 蓮' },
  tags: [],
  createdAt: '',
  updatedAt: '',
})
const page = (items: unknown[], total: number, current = 1) => ({
  items,
  page: current,
  perPage: 10,
  total,
  totalPages: Math.ceil(total / 10),
})

// renderSuspended の route で /projects/1 に移ると、ページのミドルウェア（auth）が動く
beforeEach(() => {
  registerEndpoint('/api/session', () => ({ id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' }))
})

describe('parseTaskQuery（shared/utils/task-query.ts）', () => {
  it('URL の検索パラメータを読む。既定値は undefined にする', () => {
    expect(
      parseTaskQuery({ status: 'todo', assigneeId: 'user-ren', q: ' 画面 ', sort: 'dueAt', order: 'asc', page: '3' }),
    ).toEqual({ status: 'todo', assigneeId: 'user-ren', q: '画面', sort: 'dueAt', order: 'asc', page: 3 })
    // JS なしの GET のフォームは空の項目も送る
    expect(toSearchQuery(parseTaskQuery({ q: '', status: '', assigneeId: '', sort: 'createdAt', order: 'desc' }))).toEqual({})
  })

  it('知らない値は捨てる（API に投げて 400 にしない）', () => {
    expect(toSearchQuery(parseTaskQuery({ status: 'archived', sort: 'id', order: 'up', page: '-1' }))).toEqual({})
    expect(parseTaskQuery({ page: '1.5' }).page).toBeUndefined()
    expect(parseTaskQuery({ status: ['done', 'todo'] }).status).toBe('done')
    expect(parseTaskQuery({ q: null }).q).toBeUndefined()
    expect(parseTaskQuery({ q: 'a'.repeat(150) }).q).toHaveLength(100)
  })

  it('API のクエリには 1 ページの件数を足す', () => {
    expect(toApiQuery({ status: 'doing', page: 2 })).toEqual({ status: 'doing', page: '2', perPage: '10' })
  })
})

describe('タスクの一覧の絞り込み', () => {
  it('URL の検索パラメータを確かめてからサーバールートに渡す', async () => {
    let received = ''
    registerEndpoint('/api/projects/1/tasks', {
      handler: (event) => {
        received = event.path
        return page([task(1)], 1)
      },
      once: true,
    })

    await renderSuspended(TaskListPage, { route: '/projects/1?status=doing&q=お知らせ&sort=id&page=abc' })

    const url = new URL(received, 'http://localhost')
    expect(Object.fromEntries(url.searchParams)).toEqual({ status: 'doing', q: 'お知らせ' })
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: 'ステータス' }).value).toBe('doing')
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'キーワード' }).value).toBe('お知らせ')
    expect(screen.getByText('進行中・高・2026-01-31・鈴木 蓮')).toBeDefined()
  })

  it('ページ送りのリンクは、絞り込みを残してページだけを変える', async () => {
    registerEndpoint('/api/projects/1/tasks', {
      handler: () => page([task(11)], 21, 2),
      once: true,
    })

    await renderSuspended(TaskListPage, { route: '/projects/1?status=doing&page=2' })

    expect(screen.getByText('2 / 3 ページ')).toBeDefined()
    expect(screen.getByRole('link', { name: '前へ' }).getAttribute('href')).toBe('/projects/1?status=doing')
    expect(screen.getByRole('link', { name: '次へ' }).getAttribute('href')).toBe('/projects/1?status=doing&page=3')
  })

  it.each([
    ['/projects/1?status=done', page([], 0), '条件に合うタスクはありません'],
    ['/projects/1', page([], 0), 'タスクはまだありません'],
    ['/projects/1?page=9', { ...page([], 16), page: 9 }, 'このページにはタスクがありません'],
  ])('0 件の文言（%s）', async (route, body, text) => {
    registerEndpoint('/api/projects/1/tasks', { handler: () => body, once: true })

    await renderSuspended(TaskListPage, { route })

    expect(screen.getByText(text)).toBeDefined()
  })
})
