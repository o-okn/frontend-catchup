"use server";

import { createClient, taskStatuses } from "api/client";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { apiUrl } from "@/lib/api";
import { requestCookie } from "@/lib/session";
import { type FormState, parseTaskForm, toFieldErrors } from "@/lib/task-form";

// Server Action はページの外からも POST で呼べる。ログインと権限は API が確かめる（Cookie を転送する）。
// ブラウザが付けた Origin も API に渡し、知らない Origin からの変更は API にも断らせる
async function client() {
  const origin = (await headers()).get("origin");
  return createClient(apiUrl(), {
    headers: {
      cookie: await requestCookie(),
      ...(origin ? { Origin: origin } : {}),
    },
  });
}

// .bind で渡した引数は、ブラウザから好きな値に書き換えて送れる。正の整数だけを通す
function checkId(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new Error("ID が不正です");
  }
  return value;
}

// このプロジェクトの画面（一覧・詳細・編集）を全部古いことにする。
// 今の画面はこの Server Action の応答の中で描き直され、ほかの画面は次に開いたときにサーバーで描き直される
function revalidateProject() {
  revalidatePath("/(authed)/projects/[projectId]", "layout");
}

// 401 はログイン画面へ。422 は入力欄ごとのエラー、それ以外は全体のエラーとして返す
async function failure(
  res: { status: number; json: () => Promise<unknown> },
  values?: FormState["values"],
): Promise<FormState> {
  if (res.status === 401) redirect("/login");
  if (res.status === 422) {
    const body = (await res.json()) as {
      error: { issues?: { path: string; message: string }[] };
    };
    const { fieldErrors, others } = toFieldErrors(body.error.issues);
    return {
      message: ["入力を確かめてください", ...others].join("。"),
      fieldErrors,
      values,
    };
  }
  if (res.status === 404 || res.status === 403) {
    return { message: "見つかりません（削除されたか、メンバーではありません）", values };
  }
  return { message: `保存できませんでした（${res.status}）`, values };
}

export async function createTask(
  projectId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const id = checkId(projectId);
  const { json, values } = parseTaskForm(formData);
  const res = await (await client()).api.projects[":projectId"].tasks.$post({
    param: { projectId: String(id) },
    json,
  });
  if (res.status !== 201) return failure(res, values);
  const task = await res.json();
  revalidateProject();
  // redirect は例外を投げて止まる。revalidatePath はその前に呼ぶ
  redirect(`/projects/${id}/tasks/${task.id}`);
}

export async function updateTask(
  projectId: number,
  taskId: number,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const pid = checkId(projectId);
  const tid = checkId(taskId);
  const { json, values } = parseTaskForm(formData);
  const res = await (await client()).api.tasks[":taskId"].$patch({
    param: { taskId: String(tid) },
    json,
  });
  if (res.status !== 200) return failure(res, values);
  revalidateProject();
  redirect(`/projects/${pid}/tasks/${tid}`);
}

// ステータスだけを変える。画面は楽観的に先に変わっているので、失敗したときだけ理由を返す
export async function changeStatus(
  taskId: number,
  status: string,
): Promise<{ error?: string }> {
  const tid = checkId(taskId);
  const next = taskStatuses.find((s) => s === status);
  if (!next) return { error: "ステータスが不正です" };
  const res = await (await client()).api.tasks[":taskId"].$patch({
    param: { taskId: String(tid) },
    json: { status: next },
  });
  if (res.status !== 200) {
    return { error: (await failure(res)).message };
  }
  revalidateProject();
  return {};
}

export async function postComment(
  taskId: number,
  body: string,
): Promise<{ error?: string }> {
  const tid = checkId(taskId);
  const res = await (await client()).api.tasks[":taskId"].comments.$post({
    param: { taskId: String(tid) },
    json: { body },
  });
  if (res.status !== 201) {
    const state = await failure(res);
    return {
      error: state.fieldErrors?.body
        ? `コメントを確かめてください（${state.fieldErrors.body}）`
        : state.message,
    };
  }
  revalidateProject();
  return {};
}
