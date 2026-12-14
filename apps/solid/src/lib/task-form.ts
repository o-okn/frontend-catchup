import {
  taskPriorities,
  taskStatuses,
  type Issue,
  type TaskPriority,
  type TaskStatus
} from "api/client";

export const taskFields = ["title", "body", "status", "priority", "dueAt", "assigneeId"] as const;
export type TaskField = (typeof taskFields)[number];
export type TaskValues = Record<TaskField, string>;

// action が返す失敗。values は送った値（JS なしで送ったときは、ページが描き直されるのでこれを初期値にする）
export type FormFailure = {
  ok: false;
  message: string;
  fieldErrors: Partial<Record<TaskField, string>>;
  values?: Partial<TaskValues>;
};

// action が受け取る送信の中身。JS ありなら FormData か URLSearchParams（enctype による）、
// JS なしで失敗して戻ったときの useSubmission().input は Map。どれも get で読める
export type FormInput = { get(name: string): unknown };

const text = (input: FormInput, name: string) => {
  const value = input.get(name);
  return typeof value === "string" ? value : "";
};

const oneOf = <T extends string>(list: readonly T[], value: string) =>
  list.find(item => item === value);

export function toTaskValues(input: FormInput): TaskValues {
  return Object.fromEntries(taskFields.map(name => [name, text(input, name)])) as TaskValues;
}

// フォームの値を API の本文にする。中身の検証は API に任せる（422 が返る）。空の期限・担当者は null。
// タグ（tagIds）は送らない（編集でもそのまま残る）
export function toTaskJson(values: TaskValues) {
  return {
    title: values.title,
    body: values.body,
    status: oneOf<TaskStatus>(taskStatuses, values.status),
    priority: oneOf<TaskPriority>(taskPriorities, values.priority),
    dueAt: values.dueAt || null,
    assigneeId: values.assigneeId || null
  };
}

// API の 422 の issues を入力欄ごとのエラーにする。入力欄にない path のものは全体のメッセージへ
export function toFieldErrors(issues: Issue[] = []) {
  const fieldErrors: FormFailure["fieldErrors"] = {};
  const others: string[] = [];
  for (const issue of issues) {
    const field = taskFields.find(name => name === issue.path);
    if (field) fieldErrors[field] ??= issue.message;
    else others.push(issue.message);
  }
  return { fieldErrors, others };
}

// 送られてきた ID（hidden の入力）。正の整数でなければ undefined
export function parseFormId(input: FormInput, name: string): number | undefined {
  const value = text(input, name);
  return /^[1-9]\d{0,9}$/.test(value) ? Number(value) : undefined;
}

export { text as formText };

// textarea の中身（サーバーの HTML 用）。空なら付けない。textContent を JSX に直に書くと、
// 空のときサーバーがハイドレーション用に空白 1 文字を出し、それが入力の初期値になるため
export const textContent = (text: string) => (text ? { textContent: text } : {});
