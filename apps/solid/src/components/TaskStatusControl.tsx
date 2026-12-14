import { useSubmissions } from "@solidjs/router";
import { taskStatuses, type TaskStatus } from "api/client";
import { createEffect, For, on, Show } from "solid-js";
import { statusLabel } from "~/lib/labels";
import { formText, type FormFailure } from "~/lib/task-form";
import { changeStatus } from "~/lib/tasks";

// ステータスを押したらすぐに変わって見える（楽観的更新）。
// 送っている間（action と、その後の query の読み直しの間）は、ルーターの submission に送った値が残るので、それを出す。
// 成功すると submission は消え、読み直した getTask の新しい値になる。失敗すると submission に結果が入り、
// 送った値は使わなくなる（元の値に戻る）
export default function TaskStatusControl(props: { taskId: number; status: TaskStatus }) {
  const submissions = useSubmissions(
    changeStatus,
    ([input]) => formText(input, "taskId") === String(props.taskId)
  );
  const latest = () => submissions[submissions.length - 1];
  const sending = () => {
    const current = latest();
    return current?.pending
      ? taskStatuses.find(value => value === formText(current.input[0], "status"))
      : undefined;
  };
  const shown = () => sending() ?? props.status;
  const failure = (): FormFailure | undefined => {
    const current = latest();
    const result = current?.result;
    return current && !current.pending && result && result.ok === false ? result : undefined;
  };

  // 新しく送ったら、前の失敗の submission を消す（成功した submission はルーターが消すので、
  // 残しておくと前の失敗がまた最新に見える）
  createEffect(
    on(
      () => submissions.length,
      (count, previous) => {
        if (previous === undefined || count <= previous) return;
        for (const old of [...submissions].slice(0, -1)) if (!old.pending) old.clear();
      }
    )
  );

  return (
    <form action={changeStatus} method="post" class="flex flex-wrap items-center gap-2">
      <input type="hidden" name="taskId" value={props.taskId} />
      <span>{statusLabel[shown()]}</span>
      <For each={taskStatuses}>
        {value => (
          <button
            type="submit"
            name="status"
            value={value}
            // 送っている間は押せない。続けて押すと、2 つの送信が並んで走り、着く順番で結果が変わりうる
            disabled={value === shown() || submissions.pending}
            aria-pressed={value === shown()}
            class="rounded border px-2 text-xs disabled:opacity-40"
          >
            {statusLabel[value]}にする
          </button>
        )}
      </For>
      <Show when={failure()}>
        {failure => (
          <span role="alert" class="text-red-700">
            {failure().message}
          </span>
        )}
      </Show>
    </form>
  );
}
