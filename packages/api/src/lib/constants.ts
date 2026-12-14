export const taskStatuses = ['todo', 'doing', 'done'] as const
export type TaskStatus = (typeof taskStatuses)[number]

export const taskPriorities = ['low', 'medium', 'high'] as const
export type TaskPriority = (typeof taskPriorities)[number]

export const taskSortKeys = [
  'createdAt',
  'updatedAt',
  'dueAt',
  'priority',
  'title',
] as const
export type TaskSortKey = (typeof taskSortKeys)[number]
