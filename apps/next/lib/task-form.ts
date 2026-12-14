import {
  type Issue,
  type TaskPriority,
  type TaskStatus,
  taskPriorities,
  taskStatuses,
} from "api/client";

// フォームの action の結果。useActionState の state になる。
// values は送った値。エラーで返ったとき、React がフォームを初期値に戻しても入力が消えないよう、初期値に使う
export type FormState = {
  message?: string;
  fieldErrors?: Partial<Record<TaskField, string>>;
  values?: Partial<Record<TaskField, string>>;
};

export const taskFields = [
  "title",
  "body",
  "status",
  "priority",
  "dueAt",
  "assigneeId",
] as const;
export type TaskField = (typeof taskFields)[number];

const oneOf = <T extends string>(list: readonly T[], value: string) =>
  list.find((item) => item === value);

// フォームの値（どれも文字列）を API の本文にする。中身の検証は API に任せる（422 が返る）。
// 空の期限・担当者は「なし」（null）
export function parseTaskForm(formData: FormData) {
  const get = (name: TaskField) => String(formData.get(name) ?? "");
  const values = Object.fromEntries(
    taskFields.map((name) => [name, get(name)]),
  ) as Record<TaskField, string>;
  const json: {
    title: string;
    body: string;
    status?: TaskStatus;
    priority?: TaskPriority;
    dueAt: string | null;
    assigneeId: string | null;
  } = {
    title: values.title,
    body: values.body,
    status: oneOf(taskStatuses, values.status),
    priority: oneOf(taskPriorities, values.priority),
    dueAt: values.dueAt || null,
    assigneeId: values.assigneeId || null,
  };
  return { json, values };
}

// API の 422 の issues（path と message）を、入力欄ごとのエラーにする。
// 入力欄にない path（tagIds など）のものは全体のメッセージに入れる
export function toFieldErrors(issues: Issue[] = []) {
  const fieldErrors: FormState["fieldErrors"] = {};
  const others: string[] = [];
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path);
    if (field) fieldErrors[field] ??= issue.message;
    else others.push(issue.message);
  }
  return { fieldErrors, others };
}
