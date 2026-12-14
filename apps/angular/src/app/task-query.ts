import { taskSortKeys, taskStatuses, type TaskSortKey, type TaskStatus } from 'api/client';

// タスクの一覧の絞り込み・並べ替え・ページ。URL の検索パラメータに持つ。
// 既定値のもの（並べ替えが createdAt、順が desc、1 ページ目）は URL に出さないので undefined
export interface TaskQuery {
  status?: TaskStatus;
  assigneeId?: string;
  q?: string;
  sort?: TaskSortKey;
  order?: 'asc';
  page?: number;
}

// 1 ページの件数。ページ送りが見えるよう API の既定（20）より少なくする。URL には出さない
export const perPage = 10;

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.find((item) => item === value);

// withComponentInputBinding が input() に入れた検索パラメータと、フォームの FormData を読む。
// 知らない値は捨てて既定に戻す（API に投げて 400 にしない）
export function parseTaskQuery(params: Record<string, unknown>): TaskQuery {
  const get = (key: string) => {
    const raw = params[key];
    const value: unknown = Array.isArray(raw) ? raw[0] : raw;
    return typeof value === 'string' ? value.trim() || undefined : undefined;
  };
  const sort = oneOf(taskSortKeys, get('sort'));
  const page = Number(get('page'));
  return {
    status: oneOf(taskStatuses, get('status')),
    assigneeId: get('assigneeId'),
    q: get('q')?.slice(0, 100),
    sort: sort === 'createdAt' ? undefined : sort,
    order: get('order') === 'asc' ? 'asc' : undefined,
    page: Number.isSafeInteger(page) && page > 1 ? page : undefined,
  };
}

// URL の検索パラメータ（router.navigate・routerLink の queryParams）。undefined の項目は出さない
export function toQueryParams(query: TaskQuery): Record<string, string> {
  const params: Record<string, string> = {};
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params[key] = String(value);
  }
  return params;
}

// API のクエリ（httpResource の params）。既定値は API にまかせる
export const toApiParams = (query: TaskQuery): Record<string, string> => ({
  ...toQueryParams(query),
  perPage: String(perPage),
});
