import { query } from "@solidjs/router";
import { createClient } from "api/client";
import { apiUrl, requestCookie } from "./server/session";
import { parseTaskQuery, toApiQuery, type TaskQuery } from "./task-query";

// API の失敗の振り分け（4 つの query で共通）。
// - 401: 例外。ログイン画面へ飛ばすのは (authed).tsx の getUser（戻り先を知っているのはそちら。
//   同じ遷移の中で並んで動くので、未ログインならそちらが redirect を投げる）
// - 404・403: null を返す（画面が「見つかりません」を出す。403 もプロジェクトがあることを知らせないため 404 と同じ）
// - それ以外（503 など）: 例外。いちばん近い <ErrorBoundary> が受ける
type ApiResponse = { status: number; json: () => Promise<unknown> };

async function fail(res: ApiResponse): Promise<null> {
  if (res.status === 401) throw new Error("ログインが切れました");
  if (res.status === 404 || res.status === 403) return null;
  const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
  throw new Error(body?.error?.message ?? `API が ${res.status} を返しました`);
}

const client = () => createClient(apiUrl(), { headers: { cookie: requestCookie() } });

export const getProjects = query(async () => {
  "use server";
  const res = await client().api.projects.$get();
  if (res.status !== 200) {
    await fail(res);
    return [];
  }
  const { items } = await res.json();
  return items;
}, "projects");

export const getProject = query(async (projectId: number) => {
  "use server";
  const res = await client().api.projects[":projectId"].$get({
    param: { projectId: String(projectId) }
  });
  if (res.status !== 200) return await fail(res);
  return await res.json();
}, "project");

// 絞り込みの条件も引数にする。query のキャッシュのキーは引数から作られる（"tasks[1,{"status":"doing"}]"）ので、
// 条件ごとに別のキャッシュになる
export const getTasks = query(async (projectId: number, search: TaskQuery) => {
  "use server";
  // ブラウザから呼ばれる RPC なので、引数は誰でも作れる。もう一度確かめてから API に渡す
  const safe = parseTaskQuery({ ...search, page: search.page === undefined ? undefined : String(search.page) });
  const res = await client().api.projects[":projectId"].tasks.$get({
    param: { projectId: String(projectId) },
    query: toApiQuery(safe)
  });
  if (res.status !== 200) return await fail(res);
  return await res.json();
}, "tasks");

export const getTask = query(async (taskId: number) => {
  "use server";
  const res = await client().api.tasks[":taskId"].$get({ param: { taskId: String(taskId) } });
  if (res.status !== 200) return await fail(res);
  return await res.json();
}, "task");

export const getComments = query(async (taskId: number) => {
  "use server";
  const res = await client().api.tasks[":taskId"].comments.$get({
    param: { taskId: String(taskId) }
  });
  if (res.status !== 200) return await fail(res);
  const { items } = await res.json();
  return items;
}, "comments");

export type Project = Awaited<ReturnType<typeof getProjects>>[number];
export type ProjectDetail = NonNullable<Awaited<ReturnType<typeof getProject>>>;
export type TaskPage = NonNullable<Awaited<ReturnType<typeof getTasks>>>;
export type Task = NonNullable<Awaited<ReturnType<typeof getTask>>>;
export type Comment = NonNullable<Awaited<ReturnType<typeof getComments>>>[number];
