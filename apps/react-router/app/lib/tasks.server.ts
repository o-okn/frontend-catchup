import type { ErrorBody } from "api/client";
import { createClient } from "api/client";
import { data } from "react-router";
import { apiUrl } from "./api.server";
import { browserOrigin, redirectToLogin, requestCookie } from "./session.server";
import { type FormFailure, toFieldErrors } from "./task-form";

// 書き込み用の API クライアント。Cookie に加えて、ブラウザが付けた Origin も API に渡す
// （知らない Origin からの変更は API にも断らせる）
export const mutationClient = (request: Request) =>
  createClient(apiUrl(), {
    headers: { cookie: requestCookie(request), ...browserOrigin(request) },
  });

// API の失敗を action の結果にする。401 はログイン画面へ（redirect を投げる）。
// それ以外は 4xx・5xx のステータスを付けて返す。2xx 以外の action の後は、React Router は loader を動かし直さない
export async function actionFailure(
  request: Request,
  res: { status: number; json: () => Promise<unknown> },
  values?: FormFailure["values"],
) {
  if (res.status === 401) throw redirectToLogin(request);
  if (res.status === 422) {
    const body = (await res.json()) as ErrorBody;
    const { fieldErrors, others } = toFieldErrors(body.error.issues);
    return data<FormFailure>(
      {
        ok: false,
        message: ["入力を確かめてください", ...others].join("。"),
        fieldErrors,
        values,
      },
      { status: 422 },
    );
  }
  const message =
    res.status === 404 || res.status === 403
      ? "見つかりません（削除されたか、メンバーではありません）"
      : `保存できませんでした（${res.status}）`;
  return data<FormFailure>(
    { ok: false, message, fieldErrors: {}, values },
    { status: res.status },
  );
}
