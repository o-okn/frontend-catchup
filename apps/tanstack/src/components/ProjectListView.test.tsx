import { cleanup, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { ProjectListView } from './ProjectListView'
import { renderInRouter } from './renderInRouter'

afterEach(cleanup)

const project = {
  id: 1,
  name: '社内ポータルの刷新',
  description: 'お知らせと申請の画面を作り直す',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
}

test('プロジェクトの名前と説明を並べ、詳細へリンクする', async () => {
  await renderInRouter(<ProjectListView projects={[project]} />)
  const link = await screen.findByRole('link', { name: project.name })
  expect(link.getAttribute('href')).toBe('/projects/1')
  expect(screen.getByText(project.description)).toBeDefined()
})

test('プロジェクトがなければそう書く', async () => {
  await renderInRouter(<ProjectListView projects={[]} />)
  expect(await screen.findByText('プロジェクトはまだありません')).toBeDefined()
})
