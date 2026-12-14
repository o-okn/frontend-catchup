import { fail, redirect } from '@sveltejs/kit';
import { createClient, type ErrorBody } from 'api/client';
import { type FormFailure, toFieldErrors } from '#lib/task-form.js';
import { loginUrl, requestCookie, requestOrigin } from './session.js';

// 書き込み用の API クライアント。Cookie に加えて、ブラウザが付けた Origin も API に渡す
// （知らない Origin からの変更は API にも断らせる）
export const mutationClient = (apiUrl: string, request: Request) =>
	createClient(apiUrl, {
		headers: { cookie: requestCookie(request), ...requestOrigin(request) }
	});

// API の失敗を action の結果にする。401 はログイン画面へ（redirect を投げる）。
// それ以外は fail() で 4xx・5xx のステータスを付けて返す。fail() の後、use:enhance は load を動かし直さない
export async function actionFailure(
	res: { status: number; json: () => Promise<unknown> },
	url: URL,
	extra: Pick<FormFailure, 'intent' | 'values'> = {}
) {
	// 戻り先に action の名前（?/status など）を残さない。戻ったら GET でページを開くだけ
	if (res.status === 401) redirect(303, loginUrl(new URL(url.pathname, url)));
	if (res.status === 422) {
		const body = (await res.json()) as ErrorBody;
		const { fieldErrors, others } = toFieldErrors(body.error.issues);
		return fail(422, {
			...extra,
			message: ['入力を確かめてください', ...others].join('。'),
			fieldErrors
		} satisfies FormFailure);
	}
	const message =
		res.status === 404 || res.status === 403
			? '見つかりません（削除されたか、メンバーではありません）'
			: `保存できませんでした（${res.status}）`;
	return fail(res.status, { ...extra, message, fieldErrors: {} } satisfies FormFailure);
}
