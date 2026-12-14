import type { TaskPriority, TaskStatus } from 'api/client';

export const statusLabel: Record<TaskStatus, string> = {
  todo: '未着手',
  doing: '進行中',
  done: '完了',
};

export const priorityLabel: Record<TaskPriority, string> = {
  low: '低',
  medium: '中',
  high: '高',
};
