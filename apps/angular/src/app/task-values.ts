import { HttpErrorResponse } from '@angular/common/http';
import {
  type ErrorBody,
  type Issue,
  type TaskPriority,
  type TaskStatus,
  taskPriorities,
  taskStatuses,
} from 'api/client';
import type { Task } from './api-types';

export const taskFields = ['title', 'body', 'status', 'priority', 'dueAt', 'assigneeId'] as const;
export type TaskField = (typeof taskFields)[number];
// フォームのモデル。入力欄はどれも文字列（空の期限・担当者は ''）
export type TaskValues = Record<TaskField, string>;

export const emptyTaskValues: TaskValues = {
  title: '',
  body: '',
  status: 'todo',
  priority: 'medium',
  dueAt: '',
  assigneeId: '',
};

export const toTaskValues = (task: Task): TaskValues => ({
  title: task.title,
  body: task.body,
  status: task.status,
  priority: task.priority,
  dueAt: task.dueAt ?? '',
  assigneeId: task.assignee?.id ?? '',
});

const oneOf = <T extends string>(list: readonly T[], value: string) =>
  list.find((item) => item === value);

// フォームの値を API の本文にする。中身の検証は API に任せる（422 が返る）。空の期限・担当者は null
export function toTaskJson(values: TaskValues) {
  return {
    title: values.title,
    body: values.body,
    status: oneOf<TaskStatus>(taskStatuses, values.status),
    priority: oneOf<TaskPriority>(taskPriorities, values.priority),
    dueAt: values.dueAt || null,
    assigneeId: values.assigneeId || null,
  };
}

// API の 422 の issues を入力欄ごとのエラーにする。入力欄にない path のものは全体のメッセージへ
export function toFieldErrors(issues: Issue[] = []) {
  const fieldErrors: Partial<Record<TaskField, string>> = {};
  const others: string[] = [];
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path);
    if (field) fieldErrors[field] ??= issue.message;
    else others.push(issue.message);
  }
  return { fieldErrors, others };
}

export interface SaveFailure {
  // 401 はログイン画面へ送る（呼ぶ側で）
  unauthorized: boolean;
  message: string;
  fieldErrors: Partial<Record<TaskField, string>>;
}

// 書き込みの失敗（HttpClient が投げた HttpErrorResponse）を、フォームに出す形にする
export function toSaveFailure(error: unknown): SaveFailure {
  if (!(error instanceof HttpErrorResponse)) {
    return { unauthorized: false, message: '保存できませんでした', fieldErrors: {} };
  }
  if (error.status === 422) {
    const body = error.error as ErrorBody | null;
    const { fieldErrors, others } = toFieldErrors(body?.error.issues);
    return {
      unauthorized: false,
      message: ['入力を確かめてください', ...others].join('。'),
      fieldErrors,
    };
  }
  return {
    unauthorized: error.status === 401,
    message:
      error.status === 404 || error.status === 403
        ? '見つかりません（削除されたか、メンバーではありません）'
        : `保存できませんでした（${error.status}）`,
    fieldErrors: {},
  };
}
