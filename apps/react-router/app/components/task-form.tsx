import { taskPriorities, taskStatuses } from "api/client";
import { Form, Link, useNavigation } from "react-router";
import type { ProjectDetail, Task } from "~/lib/api";
import { priorityLabel, statusLabel } from "~/lib/labels";
import type { FormFailure, TaskField } from "~/lib/task-form";

// タスクの作成と編集のフォーム。<Form method="post"> は同じ URL のルートの action に送る。
// JS が動いていれば fetch で送ってページを描き直し、JS なしならブラウザの普通の POST になる
export function TaskForm({
  members,
  task,
  failure,
  cancelTo,
}: {
  members: ProjectDetail["members"];
  task?: Task;
  failure?: FormFailure;
  cancelTo: string;
}) {
  const navigation = useNavigation();
  // このフォームを送っている間（action の後の loader・redirect 先の読み込みも含む）
  const pending = navigation.formMethod === "POST";
  const initial = (name: TaskField, fallback: string) =>
    failure?.values?.[name] ?? fallback;
  const error = (name: TaskField) =>
    failure?.fieldErrors[name] && (
      <span id={`${name}-error`} className="text-sm text-red-700">
        {failure.fieldErrors[name]}
      </span>
    );
  const invalid = (name: TaskField) =>
    failure?.fieldErrors[name]
      ? { "aria-invalid": true, "aria-describedby": `${name}-error` }
      : {};
  return (
    <Form method="post" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          タイトル
          <input
            name="title"
            required
            defaultValue={initial("title", task?.title ?? "")}
            className="rounded border border-zinc-300 px-2 py-1"
            {...invalid("title")}
          />
        </label>
        {error("title")}
      </div>
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          本文
          <textarea
            name="body"
            rows={4}
            defaultValue={initial("body", task?.body ?? "")}
            className="rounded border border-zinc-300 px-2 py-1"
            {...invalid("body")}
          />
        </label>
        {error("body")}
      </div>
      <div className="flex flex-wrap gap-3">
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            ステータス
            <select
              name="status"
              defaultValue={initial("status", task?.status ?? "todo")}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid("status")}
            >
              {taskStatuses.map((status) => (
                <option key={status} value={status}>
                  {statusLabel[status]}
                </option>
              ))}
            </select>
          </label>
          {error("status")}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            優先度
            <select
              name="priority"
              defaultValue={initial("priority", task?.priority ?? "medium")}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid("priority")}
            >
              {taskPriorities.map((priority) => (
                <option key={priority} value={priority}>
                  {priorityLabel[priority]}
                </option>
              ))}
            </select>
          </label>
          {error("priority")}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            期限
            <input
              type="date"
              name="dueAt"
              defaultValue={initial("dueAt", task?.dueAt ?? "")}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid("dueAt")}
            />
          </label>
          {error("dueAt")}
        </div>
        <div className="flex flex-col gap-1">
          <label className="flex flex-col gap-1">
            担当者
            <select
              name="assigneeId"
              defaultValue={initial("assigneeId", task?.assignee?.id ?? "")}
              className="rounded border border-zinc-300 px-2 py-1"
              {...invalid("assigneeId")}
            >
              <option value="">なし</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </label>
          {error("assigneeId")}
        </div>
      </div>
      {failure && (
        <p role="alert" className="text-red-700">
          {failure.message}
        </p>
      )}
      <div className="flex items-center gap-4">
        {/* 送っている間は押せない（二重送信の防止）。JS が動く前は効かない */}
        <button
          type="submit"
          disabled={pending}
          className="rounded bg-zinc-900 px-3 py-1 text-white disabled:opacity-50"
        >
          {pending ? "保存中…" : task ? "保存" : "作成"}
        </button>
        <Link to={cancelTo} className="text-sm underline">
          やめる
        </Link>
      </div>
    </Form>
  );
}
