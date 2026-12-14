import { cleanup, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { CommentListView, TaskDetailView } from './TaskDetailView'
import { TaskListView } from './TaskListView'
import { renderInRouter } from './renderInRouter'

afterEach(cleanup)

const at = '2026-12-01T00:00:00.000Z'
const task = {
  id: 7,
  projectId: 1,
  title: 'お知らせ一覧の画面を作る',
  body: '一覧と詳細',
  status: 'doing' as const,
  priority: 'high' as const,
  dueAt: '2026-12-20',
  assignee: { id: 'user-aoi', name: '佐藤 葵' },
  tags: [{ id: 1, name: '画面' }],
  createdAt: at,
  updatedAt: at,
}

test('タスクの一覧は詳細へのリンク', async () => {
  await renderInRouter(
    <TaskListView
      projectId={1}
      page={{ items: [task], page: 1, perPage: 20, total: 1, totalPages: 1 }}
      search={{}}
    />,
  )
  const link = await screen.findByRole('link', { name: task.title })
  expect(link.getAttribute('href')).toBe('/projects/1/tasks/7')
  expect(screen.getByText('進行中・高・2026-12-20・佐藤 葵')).toBeDefined()
  expect(screen.queryByRole('navigation')).toBeNull()
})

test('ページ送りは絞り込みを残してページだけを変える', async () => {
  await renderInRouter(
    <TaskListView
      projectId={1}
      page={{ items: [task], page: 2, perPage: 10, total: 25, totalPages: 3 }}
      search={{ status: 'doing', page: 2 }}
    />,
    '/projects/1?status=doing&page=2',
  )
  const prev = await screen.findByRole('link', { name: '前へ' })
  expect(prev.getAttribute('href')).toBe('/projects/1?status=doing')
  expect(screen.getByRole('link', { name: '次へ' }).getAttribute('href')).toBe(
    '/projects/1?status=doing&page=3',
  )
})

test('絞り込みで 0 件なら、そう出す', async () => {
  await renderInRouter(
    <TaskListView
      projectId={1}
      page={{ items: [], page: 1, perPage: 10, total: 0, totalPages: 0 }}
      search={{ status: 'done' }}
    />,
  )
  expect(await screen.findByText('条件に合うタスクはありません')).toBeDefined()
})

test('タスクの詳細とコメント', async () => {
  await renderInRouter(
    <>
      <TaskDetailView task={task} />
      <CommentListView
        comments={[
          {
            id: 1,
            taskId: 7,
            body: '見ました',
            createdAt: at,
            author: { id: 'user-ren', name: '鈴木 蓮' },
          },
        ]}
      />
    </>,
  )
  expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe(
    task.title,
  )
  expect(screen.getByText('佐藤 葵')).toBeDefined()
  expect(screen.getByText('見ました')).toBeDefined()
})

test('タスクの詳細に編集へのリンクと、ステータスの欄に差し込む部品を出す', async () => {
  await renderInRouter(
    <TaskDetailView task={task} statusControl={<button>完了にする</button>} />,
  )
  expect(
    (await screen.findByRole('link', { name: '編集' })).getAttribute('href'),
  ).toBe('/projects/1/tasks/7/edit')
  expect(screen.getByRole('button', { name: '完了にする' })).toBeDefined()
})
