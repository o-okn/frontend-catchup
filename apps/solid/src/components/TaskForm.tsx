import { A, useSubmission } from "@solidjs/router";
import { taskPriorities, taskStatuses } from "api/client";
import { For, Show } from "solid-js";
import { priorityLabel, statusLabel } from "~/lib/labels";
import type { ProjectDetail, Task } from "~/lib/projects";
import { formText, textContent, type FormFailure, type TaskField } from "~/lib/task-form";
import { createTask, updateTask } from "~/lib/tasks";

// タスクの作成と編集のフォーム。<form action={action} method="post"> は、JS が動いていればルーターが
// 受け取って action を呼び、JS なしならサーバー関数の URL への普通の POST になる
export default function TaskForm(props: {
  projectId: number;
  members: ProjectDetail["members"];
  task?: Task;
  cancelHref: string;
}) {
  const action = () => (props.task ? updateTask : createTask);
  // このフォームの最新の送信。送信中か、失敗の結果か。成功（redirect）なら遷移の後にルーターが消す。
  // JS なしで失敗して戻ってきたときは、サーバーがクッキー（flash）で渡した結果と送った値が入る
  const submission = useSubmission(props.task ? updateTask : createTask, ([input]) =>
    formText(input, "projectId") === String(props.projectId)
  );
  const failure = (): FormFailure | undefined => {
    const result = submission.result;
    return !submission.pending && result && result.ok === false ? result : undefined;
  };
  // 送ったら（送信中も失敗の後も）、送った値を入力欄の値にする。value はリアクティブに DOM の値を
  // 書き換えるので、送信の前後で入力が消えないように、送った値から外さない
  const initial = (name: TaskField, fallback: string) => {
    const input = submission.input?.[0];
    return input ? formText(input, name) : fallback;
  };
  const errorOf = (name: TaskField) => failure()?.fieldErrors[name];
  const invalid = (name: TaskField) =>
    errorOf(name) ? { "aria-invalid": true, "aria-describedby": `${name}-error` } : {};
  const FieldError = (p: { name: TaskField }) => (
    <Show when={errorOf(p.name)}>
      {message => (
        <span id={`${p.name}-error`} class="text-sm text-red-700">
          {message()}
        </span>
      )}
    </Show>
  );

  return (
    <form action={action()} method="post" class="flex flex-col gap-3">
      <input type="hidden" name="projectId" value={props.projectId} />
      <Show when={props.task}>{task => <input type="hidden" name="taskId" value={task().id} />}</Show>
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          タイトル
          <input
            name="title"
            required
            value={initial("title", props.task?.title ?? "")}
            class="rounded border px-2 py-1"
            {...invalid("title")}
          />
        </label>
        <FieldError name="title" />
      </div>
      <div class="flex flex-col gap-1">
        <label class="flex flex-col gap-1">
          本文
          <textarea
            name="body"
            rows={4}
            // value は DOM のプロパティなので、サーバーの HTML には出ない。JS なしでも中身が入るよう
            // textContent（textarea の初期値）にも入れる。ただし中身があるときだけ: textContent を直に書くと、
            // 空のときサーバーが空白 1 文字を出し（ハイドレーション用）、それが入力の初期値になる
            value={initial("body", props.task?.body ?? "")}
            {...textContent(initial("body", props.task?.body ?? ""))}
            class="rounded border px-2 py-1"
            {...invalid("body")}
          />
        </label>
        <FieldError name="body" />
      </div>
      <div class="flex flex-wrap gap-3">
        <div class="flex flex-col gap-1">
          <label class="flex flex-col gap-1">
            ステータス
            <select name="status" class="rounded border px-2 py-1" {...invalid("status")}>
              <For each={taskStatuses}>
                {status => (
                  <option
                    value={status}
                    selected={status === initial("status", props.task?.status ?? "todo")}
                  >
                    {statusLabel[status]}
                  </option>
                )}
              </For>
            </select>
          </label>
          <FieldError name="status" />
        </div>
        <div class="flex flex-col gap-1">
          <label class="flex flex-col gap-1">
            優先度
            <select name="priority" class="rounded border px-2 py-1" {...invalid("priority")}>
              <For each={taskPriorities}>
                {priority => (
                  <option
                    value={priority}
                    selected={priority === initial("priority", props.task?.priority ?? "medium")}
                  >
                    {priorityLabel[priority]}
                  </option>
                )}
              </For>
            </select>
          </label>
          <FieldError name="priority" />
        </div>
        <div class="flex flex-col gap-1">
          <label class="flex flex-col gap-1">
            期限
            <input
              type="date"
              name="dueAt"
              value={initial("dueAt", props.task?.dueAt ?? "")}
              class="rounded border px-2 py-1"
              {...invalid("dueAt")}
            />
          </label>
          <FieldError name="dueAt" />
        </div>
        <div class="flex flex-col gap-1">
          <label class="flex flex-col gap-1">
            担当者
            <select name="assigneeId" class="rounded border px-2 py-1" {...invalid("assigneeId")}>
              <option value="" selected={initial("assigneeId", props.task?.assignee?.id ?? "") === ""}>
                なし
              </option>
              <For each={props.members}>
                {member => (
                  <option
                    value={member.id}
                    selected={member.id === initial("assigneeId", props.task?.assignee?.id ?? "")}
                  >
                    {member.name}
                  </option>
                )}
              </For>
            </select>
          </label>
          <FieldError name="assigneeId" />
        </div>
      </div>
      <Show when={failure()}>
        {failure => (
          <p role="alert" class="text-red-700">
            {failure().message}
          </p>
        )}
      </Show>
      <div class="flex items-center gap-4">
        {/* 送っている間は押せない（二重送信の防止）。JS が動く前は効かない */}
        <button
          type="submit"
          disabled={submission.pending}
          class="rounded bg-blue-600 px-3 py-1 text-white disabled:opacity-50"
        >
          {submission.pending ? "保存中…" : props.task ? "保存" : "作成"}
        </button>
        <A href={props.cancelHref} class="text-sm underline">
          やめる
        </A>
      </div>
    </form>
  );
}
