import {
  type Issue,
  type TaskPriority,
  type TaskStatus,
  taskPriorities,
  taskStatuses,
} from "api/client";

export const taskFields = [
  "title",
  "body",
  "status",
  "priority",
  "dueAt",
  "assigneeId",
] as const;
export type TaskField = (typeof taskFields)[number];
export type TaskValues = Record<TaskField, string>;

// action が返す失敗。values は送った値。JS なしで送ったときはページ全体がサーバーで描き直されるので、
// これを初期値にしないと入力が消える
export type FormFailure = {
  ok: false;
  message: string;
  fieldErrors: Partial<Record<TaskField, string>>;
  values?: Partial<TaskValues>;
};

const oneOf = <T extends string>(list: readonly T[], value: string) =>
  list.find((item) => item === value);

export function toTaskValues(formData: FormData): TaskValues {
  return Object.fromEntries(
    taskFields.map((name) => [name, String(formData.get(name) ?? "")]),
  ) as TaskValues;
}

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
  const fieldErrors: FormFailure["fieldErrors"] = {};
  const others: string[] = [];
  for (const issue of issues) {
    const field = taskFields.find((name) => name === issue.path);
    if (field) fieldErrors[field] ??= issue.message;
    else others.push(issue.message);
  }
  return { fieldErrors, others };
}
