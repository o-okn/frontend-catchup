import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { priorityLabel, statusLabel } from "~/lib/labels";
import type { TaskPage } from "~/lib/projects";
import { toSearchString, type TaskQuery } from "~/lib/task-query";

export default function TaskList(props: { projectId: number; page: TaskPage; query: TaskQuery }) {
  const filtered = () =>
    props.query.status !== undefined ||
    props.query.assigneeId !== undefined ||
    props.query.q !== undefined;
  // ページ送りのリンク。絞り込みと並べ替えはそのままにページだけを変える
  const pageHref = (n: number) =>
    `/projects/${props.projectId}${toSearchString({ ...props.query, page: n > 1 ? n : undefined })}`;

  return (
    <section>
      <div class="mb-2 flex items-center justify-between">
        <h2 class="font-semibold">タスク（{props.page.total} 件）</h2>
        <A href={`/projects/${props.projectId}/tasks/new`} class="text-sm underline">
          タスクを作る
        </A>
      </div>
      <Show
        when={props.page.items.length > 0}
        fallback={
          <p>
            {props.page.total > 0
              ? "このページにはタスクがありません"
              : filtered()
                ? "条件に合うタスクはありません"
                : "タスクはまだありません"}
          </p>
        }
      >
        <ul class="divide-y rounded border">
          <For each={props.page.items}>
            {task => (
              <li class="flex justify-between gap-4 p-3">
                <A href={`/projects/${props.projectId}/tasks/${task.id}`} class="underline">
                  {task.title}
                </A>
                <span class="shrink-0 text-sm text-gray-600">
                  {statusLabel[task.status]}・{priorityLabel[task.priority]}
                  {task.dueAt && `・${task.dueAt}`}
                  {task.assignee && `・${task.assignee.name}`}
                </span>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <Show when={props.page.totalPages > 1}>
        <nav aria-label="ページ送り" class="mt-3 flex items-center gap-4 text-sm">
          <Show when={props.page.page > 1} fallback={<span class="text-gray-400">前へ</span>}>
            <A href={pageHref(props.page.page - 1)} noScroll class="underline">
              前へ
            </A>
          </Show>
          <span>
            {props.page.page} / {props.page.totalPages} ページ
          </span>
          <Show
            when={props.page.page < props.page.totalPages}
            fallback={<span class="text-gray-400">次へ</span>}
          >
            <A href={pageHref(props.page.page + 1)} noScroll class="underline">
              次へ
            </A>
          </Show>
        </nav>
      </Show>
    </section>
  );
}
