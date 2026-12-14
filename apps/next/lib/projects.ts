import { createClient } from "api/client";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { apiUrl } from "./api";
import { requestCookie } from "./session";
import { type TaskQuery, toApiQuery } from "./task-query";

// URL の `[projectId]` などは文字列。正の整数でなければ、API を呼ばずに 404 にする
export function parseId(value: string): number | null {
  return /^[1-9]\d*$/.test(value) ? Number(value) : null;
}

async function client() {
  return createClient(apiUrl(), {
    headers: { cookie: await requestCookie() },
  });
}

// API の失敗を画面の分岐に変える。
// 401 はログイン画面へ、404 と 403（メンバーでない）は not-found.tsx へ、それ以外は error.tsx へ
function fail(res: { status: number }, what: string): never {
  if (res.status === 401) redirect("/login");
  if (res.status === 404 || res.status === 403) notFound();
  throw new Error(`${what}を読み込めませんでした（${res.status}）`);
}

// レイアウトとページの両方から呼んでも、1 回の描画で API を呼ぶのは 1 回
export const getProject = cache(async (projectId: number) => {
  const res = await (
    await client()
  ).api.projects[":projectId"].$get({
    param: { projectId: String(projectId) },
  });
  if (res.status !== 200) fail(res, "プロジェクト");
  return res.json();
});

export async function getTasks(projectId: number, query: TaskQuery = {}) {
  const res = await (
    await client()
  ).api.projects[":projectId"].tasks.$get({
    param: { projectId: String(projectId) },
    query: toApiQuery(query),
  });
  if (res.status !== 200) fail(res, "タスク");
  return res.json();
}

export async function getTask(taskId: number) {
  const res = await (
    await client()
  ).api.tasks[":taskId"].$get({ param: { taskId: String(taskId) } });
  if (res.status !== 200) fail(res, "タスク");
  return res.json();
}

export async function getComments(taskId: number) {
  const res = await (
    await client()
  ).api.tasks[":taskId"].comments.$get({ param: { taskId: String(taskId) } });
  if (res.status !== 200) fail(res, "コメント");
  return (await res.json()).items;
}
