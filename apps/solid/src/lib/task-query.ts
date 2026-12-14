import { taskSortKeys, taskStatuses, type TaskSortKey, type TaskStatus } from "api/client";

// タスクの一覧の絞り込み・並べ替え・ページ。URL の検索パラメータに持つ。
// 既定値のもの（並べ替えが createdAt、順が desc、1 ページ目）は URL に出さないので undefined
export type TaskQuery = {
  status?: TaskStatus;
  assigneeId?: string;
  q?: string;
  sort?: TaskSortKey;
  order?: "asc";
  page?: number;
};

// 1 ページの件数。ページ送りが見えるよう API の既定（20）より少なくする。URL には出さない
export const perPage = 10;

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.find(item => item === value);

// useSearchParams() と preload の location.query（どちらも Record<string, string | string[] | undefined>）を読む。
// ?status=a&status=b は配列で届くので先頭を使う。知らない値は捨てて既定に戻す（API に投げて 400 にしない）
// サーバー関数の中でも、ブラウザから届いた引数（型どおりとは限らない）を確かめ直すのに使う
export function parseTaskQuery(params: Record<string, unknown>): TaskQuery {
  const get = (key: string) => {
    const raw = params[key];
    const value: unknown = Array.isArray(raw) ? raw[0] : raw;
    return typeof value === "string" ? value.trim() || undefined : undefined;
  };
  const sort = oneOf(taskSortKeys, get("sort"));
  const page = Number(get("page"));
  return {
    status: oneOf(taskStatuses, get("status")),
    assigneeId: get("assigneeId"),
    q: get("q")?.slice(0, 100),
    sort: sort === "createdAt" ? undefined : sort,
    order: get("order") === "asc" ? "asc" : undefined,
    page: Number.isSafeInteger(page) && page > 1 ? page : undefined
  };
}

// URL の検索パラメータ。undefined の項目は出さない
export function toSearchString(query: TaskQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  return params.size > 0 ? `?${params}` : "";
}

// API のクエリ。既定値は API にまかせる
export function toApiQuery(query: TaskQuery) {
  return {
    status: query.status,
    assigneeId: query.assigneeId,
    q: query.q,
    sort: query.sort,
    order: query.order,
    page: query.page === undefined ? undefined : String(query.page),
    perPage: String(perPage)
  };
}
