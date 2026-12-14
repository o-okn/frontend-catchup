import { taskSortKeys, taskStatuses } from "api/client";
import { useEffect, useRef } from "react";
import { Form, useLocation, useNavigation, useSubmit } from "react-router";
import type { ProjectDetail } from "~/lib/api";
import { sortLabel, statusLabel } from "~/lib/labels";
import { parseTaskQuery, type TaskQuery, toSearchParams } from "~/lib/task-query";

// キーワードを打ち終わってから URL を変えるまでの待ち時間
const debounceMs = 300;

// 絞り込みのフォーム。<Form method="get"> は JS なしでも普通の GET のフォームとして動く。
// JS が動いた後は useSubmit で、同じ GET を React Router の遷移として送る（loader が動き直す）
export function TaskFilters({
  members,
  query,
  children,
}: {
  members: ProjectDetail["members"];
  query: TaskQuery;
  children: React.ReactNode;
}) {
  const submit = useSubmit();
  const navigation = useNavigation();
  const location = useLocation();
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // このページの検索パラメータだけが変わる遷移を待っている間（薄くするのはレイアウトの useNavigation）
  const searching =
    navigation.state === "loading" &&
    navigation.location.pathname === location.pathname;

  // 戻る・進むや、ページ送りのリンクで URL が変わったら、フォームの中身を URL に合わせる
  useEffect(() => {
    const fields = formRef.current?.elements;
    if (!fields) return;
    for (const [name, value] of [
      ["status", query.status],
      ["assigneeId", query.assigneeId],
      ["q", query.q],
      ["sort", query.sort],
      ["order", query.order],
    ] as const) {
      const field = fields.namedItem(name) as HTMLInputElement | null;
      if (field && document.activeElement !== field) field.value = value ?? "";
    }
  }, [query.status, query.assigneeId, query.q, query.sort, query.order]);

  useEffect(() => () => clearTimeout(timer.current), []);

  // フォームの今の値から検索パラメータを作る。空の項目と既定値は URL に出さず、1 ページ目に戻す
  function apply() {
    clearTimeout(timer.current);
    const form = formRef.current;
    if (!form) return;
    const next = parseTaskQuery(
      new URLSearchParams(
        [...new FormData(form)].map(([key, value]) => [key, String(value)]),
      ),
    );
    // replace: 文字を打つたびに履歴を増やさない。preventScrollReset: 一番上に戻さない
    void submit(toSearchParams({ ...next, page: undefined }), {
      method: "get",
      replace: true,
      preventScrollReset: true,
    });
  }

  return (
    <>
      <Form
        ref={formRef}
        method="get"
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          apply();
        }}
        onChange={(event) => {
          if ((event.target as HTMLElement).getAttribute("name") === "q") {
            clearTimeout(timer.current);
            timer.current = setTimeout(apply, debounceMs);
          } else {
            apply();
          }
        }}
        className="mb-4 flex flex-wrap items-end gap-3 text-sm"
      >
        <label className="flex flex-col gap-1">
          キーワード
          <input
            type="search"
            name="q"
            defaultValue={query.q}
            maxLength={100}
            className="rounded border border-zinc-300 px-2 py-1"
          />
        </label>
        <label className="flex flex-col gap-1">
          ステータス
          <select
            name="status"
            defaultValue={query.status ?? ""}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            <option value="">すべて</option>
            {taskStatuses.map((status) => (
              <option key={status} value={status}>
                {statusLabel[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          担当者
          <select
            name="assigneeId"
            defaultValue={query.assigneeId ?? ""}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            <option value="">すべて</option>
            {members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          並べ替え
          <select
            name="sort"
            defaultValue={query.sort ?? "createdAt"}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            {taskSortKeys.map((key) => (
              <option key={key} value={key}>
                {sortLabel[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          順
          <select
            name="order"
            defaultValue={query.order ?? "desc"}
            className="rounded border border-zinc-300 px-2 py-1"
          >
            <option value="desc">降順</option>
            <option value="asc">昇順</option>
          </select>
        </label>
        <button type="submit" className="rounded border border-zinc-300 px-3 py-1">
          絞り込む
        </button>
      </Form>
      <div aria-busy={searching}>{children}</div>
    </>
  );
}
