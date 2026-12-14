// サーバーだけで使う（src/lib/tasks.ts の action の "use server" の中から呼ぶ）。
// 書き込みの API を呼び、成功なら redirect（作成・編集）か何も返さない（ステータス・コメント）、失敗なら FormFailure を返す
import { json, redirect } from "@solidjs/router";
import { createClient, taskStatuses, type ErrorBody } from "api/client";
import { getRequestEvent } from "solid-js/web";
import { safeRedirect } from "../safe-redirect";
import {
  formText,
  parseFormId,
  toFieldErrors,
  toTaskJson,
  toTaskValues,
  type FormFailure,
  type FormInput
} from "../task-form";
import { apiUrl, loginUrl, requestCookie, requestOrigin } from "./session";

// 書き込み用の API クライアント。Cookie に加えて、ブラウザが付けた Origin も API に渡す
// （知らない Origin からの変更は API にも断らせる）
const client = () =>
  createClient(apiUrl(), { headers: { cookie: requestCookie(), ...requestOrigin() } });

type ApiResponse = { status: number; json: () => Promise<unknown> };

// 失敗は例外にせず、値（FormFailure）で返す。revalidate: [] は「どの query も読み直さない」
// （ルーターは空のキーに何も当てない）。入力の誤りで画面のデータを読み直す必要はない
const fail = (failure: FormFailure) => json(failure, { revalidate: [] });

const badRequest = (values?: FormFailure["values"]) =>
  fail({ ok: false, message: "不正な送信です", fieldErrors: {}, values });

// フォームを送ってきたページ（JS なしならブラウザの Referer）。ログインが切れたときの戻り先にする
const refererPath = () => {
  const referer = getRequestEvent()?.request.headers.get("referer");
  if (!referer) return "/";
  const url = new URL(referer);
  return safeRedirect(url.pathname + url.search);
};

async function failure(res: ApiResponse, values?: FormFailure["values"]) {
  if (res.status === 401) throw redirect(loginUrl(refererPath()));
  if (res.status === 422) {
    const body = (await res.json()) as ErrorBody;
    const { fieldErrors, others } = toFieldErrors(body.error.issues);
    return fail({
      ok: false,
      message: ["入力を確かめてください", ...others].join("。"),
      fieldErrors,
      values
    });
  }
  const message =
    res.status === 404 || res.status === 403
      ? "見つかりません（削除されたか、メンバーではありません）"
      : `保存できませんでした（${res.status}）`;
  return fail({ ok: false, message, fieldErrors: {}, values });
}

// 作成。成功したら作ったタスクの詳細へ。redirect に revalidate を付けないので、ブラウザのルーターは
// 持っている query の結果を全部古いことにする（一覧に戻っても書く前の一覧は出ない）。
// 飛び先のデータは single flight で同じ応答に入って届く
export async function saveNewTask(input: FormInput) {
  const projectId = parseFormId(input, "projectId");
  const values = toTaskValues(input);
  if (!projectId) return badRequest(values);
  const res = await client().api.projects[":projectId"].tasks.$post({
    param: { projectId: String(projectId) },
    json: toTaskJson(values)
  });
  if (res.status !== 201) return failure(res, values);
  const task = await res.json();
  throw redirect(`/projects/${projectId}/tasks/${task.id}`);
}

export async function saveTask(input: FormInput) {
  const projectId = parseFormId(input, "projectId");
  const taskId = parseFormId(input, "taskId");
  const values = toTaskValues(input);
  if (!projectId || !taskId) return badRequest(values);
  const res = await client().api.tasks[":taskId"].$patch({
    param: { taskId: String(taskId) },
    json: toTaskJson(values)
  });
  if (res.status !== 200) return failure(res, values);
  throw redirect(`/projects/${projectId}/tasks/${taskId}`);
}

// ステータスとコメントは、成功したら何も返さない。ルーターは今の画面の query を全部読み直す
// （single flight なら、読み直した結果も同じ応答に入って届く）
export async function saveStatus(input: FormInput) {
  const taskId = parseFormId(input, "taskId");
  const status = taskStatuses.find(value => value === formText(input, "status"));
  if (!taskId || !status) return badRequest();
  const res = await client().api.tasks[":taskId"].$patch({
    param: { taskId: String(taskId) },
    json: { status }
  });
  if (res.status !== 200) return failure(res);
}

export async function saveComment(input: FormInput) {
  const taskId = parseFormId(input, "taskId");
  const body = formText(input, "body");
  if (!taskId) return badRequest({ body });
  const res = await client().api.tasks[":taskId"].comments.$post({
    param: { taskId: String(taskId) },
    json: { body }
  });
  if (res.status !== 201) return failure(res, { body });
}
