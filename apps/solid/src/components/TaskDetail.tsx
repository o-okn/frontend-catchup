import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { priorityLabel, statusLabel } from "~/lib/labels";
import type { Comment, Task } from "~/lib/projects";

export function TaskDetail(props: { task: Task }) {
  return (
    <article>
      <A href={`/projects/${props.task.projectId}`} class="text-sm underline">
        タスクの一覧へ
      </A>
      <h2 class="mt-2 text-xl font-bold">{props.task.title}</h2>
      <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
        <dt>ステータス</dt>
        <dd>{statusLabel[props.task.status]}</dd>
        <dt>優先度</dt>
        <dd>{priorityLabel[props.task.priority]}</dd>
        <dt>担当</dt>
        <dd>{props.task.assignee?.name ?? "なし"}</dd>
        <dt>期限</dt>
        <dd>{props.task.dueAt ?? "なし"}</dd>
        <dt>タグ</dt>
        <dd>{props.task.tags.map(tag => tag.name).join("、") || "なし"}</dd>
      </dl>
      <Show when={props.task.body}>
        <p class="mt-4 whitespace-pre-wrap">{props.task.body}</p>
      </Show>
    </article>
  );
}

export function CommentList(props: { comments: Comment[] }) {
  return (
    <>
      <h3 class="mb-2 font-semibold">コメント（{props.comments.length} 件）</h3>
      <Show
        when={props.comments.length > 0}
        fallback={<p class="text-sm text-gray-600">コメントはまだありません</p>}
      >
        <ul class="space-y-2">
          <For each={props.comments}>
            {comment => (
              <li class="rounded border p-2">
                <p class="text-sm text-gray-600">{comment.author.name}</p>
                <p class="whitespace-pre-wrap">{comment.body}</p>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </>
  );
}
