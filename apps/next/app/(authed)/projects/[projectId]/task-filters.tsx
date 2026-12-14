"use client";

import { taskSortKeys, taskStatuses } from "api/client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";
import type { ProjectDetail } from "@/lib/api";
import { sortLabel, statusLabel } from "@/lib/labels";
import { parseTaskQuery, type TaskQuery, toSearchString } from "@/lib/task-query";

// キーワードを打ち終わってから URL を変えるまでの待ち時間
const debounceMs = 300;

// 絞り込みのフォーム。JS が動く前（や JS なし）は普通の GET のフォームとして送られ、
// 動いた後は router.replace でページだけをサーバーに描き直させる
export function TaskFilters({
  members,
  query,
  children,
}: {
  members: ProjectDetail["members"];
  query: TaskQuery;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [pending, startTransition] = useTransition();

  // 戻る・進むや、ページ送りのリンクで URL が変わったら、フォームの中身を URL に合わせる
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const fields = form.elements;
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

  // ページを離れたら、待っているデバウンスを捨てる（打ってすぐタスクへのリンクを押したとき、一覧に戻されない）
  useEffect(() => () => clearTimeout(timer.current), []);

  // フォームの今の値から URL を作る。条件を変えたら 1 ページ目に戻す
  function apply() {
    clearTimeout(timer.current);
    const form = formRef.current;
    if (!form) return;
    const values = Object.fromEntries(
      [...new FormData(form)].map(([key, value]) => [key, String(value)]),
    );
    const next = toSearchString({ ...parseTaskQuery(values), page: undefined });
    // replace: 文字を打つたびに履歴を増やさない。scroll: false: 一番上に戻さない
    startTransition(() => {
      router.replace(`${pathname}${next}`, { scroll: false });
    });
  }

  return (
    <>
      <form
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
      </form>
      {/* 新しい結果が届くまでは前の結果を薄く出しておく（transition の間） */}
      <div aria-busy={pending} className={pending ? "opacity-50" : undefined}>
        {children}
      </div>
    </>
  );
}
