import { A } from "@solidjs/router";
import { For, Show, type JSX } from "solid-js";
import { priorityLabel, statusLabel } from "~/lib/labels";
import type { Comment, Task } from "~/lib/projects";

// statusControl: ステータスの欄に出す部品（ステータスを変えるボタン）。なければ文字だけ
export function TaskDetail(props: { task: Task; statusControl?: JSX.Element }) {
  return (
    <article>
      <div class="flex gap-4 text-sm">
        <A href={`/projects/${props.task.projectId}`} class="underline">
          タスクの一覧へ
        </A>
        <A href={`/projects/${props.task.projectId}/tasks/${props.task.id}/edit`} class="underline">
          編集
        </A>
      </div>
      <h2 class="mt-2 text-xl font-bold">{props.task.title}</h2>
      <dl class="mt-2 grid grid-cols-[auto_1fr] gap-x-4 text-sm">
        <dt>ステータス</dt>
        <dd>{props.statusControl ?? statusLabel[props.task.status]}</dd>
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

// form: 一覧の下に出す投稿のフォーム（送信中のコメントもそこに出る）
export function CommentList(props: { comments: Comment[]; form?: JSX.Element }) {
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
      {props.form}
    </>
  );
}
