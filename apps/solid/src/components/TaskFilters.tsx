import { useSearchParams } from "@solidjs/router";
import { createEffect, For, on, onCleanup } from "solid-js";
import { sortLabel, statusLabel } from "~/lib/labels";
import type { ProjectDetail } from "~/lib/projects";
import { parseTaskQuery, type TaskQuery } from "~/lib/task-query";
import { taskSortKeys, taskStatuses } from "api/client";

// キーワードを打ち終わってから URL を変えるまでの待ち時間
const debounceMs = 300;

// 絞り込みのフォーム。<form method="get"> は JS なしでも普通の GET のフォームとして動く。
// JS が動いた後は送信を止めて、setSearchParams で URL の検索パラメータだけを変える
export default function TaskFilters(props: {
  members: ProjectDetail["members"];
  query: TaskQuery;
}) {
  const [, setSearchParams] = useSearchParams();
  let form!: HTMLFormElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(timer));

  // 項目の値は最初の描画で入れるだけ（value={props.query.q} にすると、URL が変わるたびに
  // 入力中の文字まで書き換わるため）。戻る・進むやページ送りで URL が変わったら、ここで合わせる
  createEffect(
    on(
      () => props.query,
      query => {
        for (const [name, value] of [
          ["q", query.q ?? ""],
          ["status", query.status ?? ""],
          ["assigneeId", query.assigneeId ?? ""],
          ["sort", query.sort ?? "createdAt"],
          ["order", query.order ?? "desc"]
        ] as const) {
          const field = form.elements.namedItem(name) as HTMLInputElement | null;
          if (field && document.activeElement !== field) field.value = value;
        }
      },
      { defer: true }
    )
  );

  // フォームの今の値から検索パラメータを作る。空の項目と既定値は URL に出さず、1 ページ目に戻す
  function apply() {
    clearTimeout(timer);
    const next = parseTaskQuery(Object.fromEntries(new FormData(form)));
    // setSearchParams は今の検索パラメータに混ぜる。undefined のキーは消える。
    // replace: 文字を打つたびに履歴を増やさない（一番上へのスクロールは setSearchParams の既定でしない）
    setSearchParams(
      {
        status: next.status,
        assigneeId: next.assigneeId,
        q: next.q,
        sort: next.sort,
        order: next.order,
        page: undefined
      },
      { replace: true }
    );
  }

  const initial = props.query;
  return (
    <form
      ref={form}
      method="get"
      role="search"
      class="mb-4 flex flex-wrap items-end gap-3 text-sm"
      onSubmit={event => {
        event.preventDefault();
        apply();
      }}
      onChange={event => {
        if ((event.target as HTMLElement).getAttribute("name") !== "q") apply();
      }}
      onInput={event => {
        if ((event.target as HTMLElement).getAttribute("name") === "q") {
          clearTimeout(timer);
          timer = setTimeout(apply, debounceMs);
        }
      }}
    >
      <label class="flex flex-col gap-1">
        キーワード
        <input
          type="search"
          name="q"
          value={initial.q ?? ""}
          maxLength={100}
          class="rounded border px-2 py-1"
        />
      </label>
      <label class="flex flex-col gap-1">
        ステータス
        <select name="status" class="rounded border px-2 py-1">
          <option value="">すべて</option>
          <For each={taskStatuses}>
            {status => (
              <option value={status} selected={status === initial.status}>
                {statusLabel[status]}
              </option>
            )}
          </For>
        </select>
      </label>
      <label class="flex flex-col gap-1">
        担当者
        <select name="assigneeId" class="rounded border px-2 py-1">
          <option value="">すべて</option>
          <For each={props.members}>
            {member => (
              <option value={member.id} selected={member.id === initial.assigneeId}>
                {member.name}
              </option>
            )}
          </For>
        </select>
      </label>
      <label class="flex flex-col gap-1">
        並べ替え
        <select name="sort" class="rounded border px-2 py-1">
          <For each={taskSortKeys}>
            {key => (
              <option value={key} selected={key === (initial.sort ?? "createdAt")}>
                {sortLabel[key]}
              </option>
            )}
          </For>
        </select>
      </label>
      <label class="flex flex-col gap-1">
        順
        <select name="order" class="rounded border px-2 py-1">
          <option value="desc">降順</option>
          <option value="asc" selected={initial.order === "asc"}>
            昇順
          </option>
        </select>
      </label>
      <button type="submit" class="rounded border px-3 py-1">
        絞り込む
      </button>
    </form>
  );
}
