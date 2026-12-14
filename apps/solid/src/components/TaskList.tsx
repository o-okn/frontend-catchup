import { A } from "@solidjs/router";
import { For, Show } from "solid-js";
import { statusLabel } from "~/lib/labels";
import type { TaskPage } from "~/lib/projects";

export default function TaskList(props: { projectId: number; page: TaskPage }) {
  return (
    <Show when={props.page.items.length > 0} fallback={<p>タスクはまだありません</p>}>
      <section>
        <h2 class="mb-2 font-semibold">タスク（{props.page.total} 件）</h2>
        <ul class="divide-y rounded border">
          <For each={props.page.items}>
            {task => (
              <li class="flex justify-between gap-4 p-3">
                <A href={`/projects/${props.projectId}/tasks/${task.id}`} class="underline">
                  {task.title}
                </A>
                <span class="shrink-0 text-sm text-gray-600">{statusLabel[task.status]}</span>
              </li>
            )}
          </For>
        </ul>
        <Show when={props.page.total > props.page.items.length}>
          <p class="mt-2 text-sm text-gray-600">
            先頭の {props.page.items.length} 件を表示しています
          </p>
        </Show>
      </section>
    </Show>
  );
}
