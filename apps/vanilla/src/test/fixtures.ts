import type { Project, Task, TaskPage } from '../lib/api.ts'

export const project: Project = {
  id: 1,
  name: 'Web サイトのリニューアル',
  description: '',
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  members: [
    { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com', role: 'owner' },
    { id: 'user-ren', name: '鈴木 蓮', email: 'ren@example.com', role: 'member' },
  ],
  tags: [{ id: 1, name: 'design' }],
}

export const task = (id: number, patch: Partial<Task> = {}): Task => ({
  id,
  projectId: 1,
  title: `タスク ${id}`,
  body: '',
  status: 'todo',
  priority: 'medium',
  dueAt: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  assignee: null,
  tags: [],
  ...patch,
})

export const taskPage = (items: Task[]): TaskPage => ({
  items,
  page: 1,
  perPage: 20,
  total: items.length,
  totalPages: items.length === 0 ? 0 : 1,
})
