import type { TaskPriority, TaskSortKey, TaskStatus } from "api/client";

export const statusLabel: Record<TaskStatus, string> = {
  todo: "未着手",
  doing: "進行中",
  done: "完了",
};

export const priorityLabel: Record<TaskPriority, string> = {
  low: "低",
  medium: "中",
  high: "高",
};

export const sortLabel: Record<TaskSortKey, string> = {
  createdAt: "作成日",
  updatedAt: "更新日",
  dueAt: "期限",
  priority: "優先度",
  title: "タイトル",
};
