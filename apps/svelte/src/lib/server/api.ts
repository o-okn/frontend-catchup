import { error, redirect } from '@sveltejs/kit';
import { createClient } from 'api/client';
import { loginUrl, requestCookie } from './session.js';

// ブラウザの Cookie を付けて API を呼ぶ型付きクライアント
export const apiClient = (apiUrl: string, request: Request) =>
	createClient(apiUrl, { headers: { cookie: requestCookie(request) } });

type ApiResponse = { status: number; json: () => Promise<unknown> };

const messageOf = async (res: ApiResponse): Promise<string> => {
	const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
	return body?.error?.message ?? `API が ${res.status} を返しました`;
};

// load の中で API の失敗を振り分ける。どれも投げるので、この後には戻らない
// - 401: ログイン画面へ（load を通った後にセッションが切れていた）
// - 404・403: 404（403 もプロジェクトがあることを知らせないため 404 と同じ）
// - それ以外（503 など）: そのステータスのまま。いちばん近い +error.svelte が描く
export async function throwApiError(res: ApiResponse, url: URL, what: string): Promise<never> {
	if (res.status === 401) redirect(303, loginUrl(url));
	if (res.status === 404 || res.status === 403) error(404, `${what}が見つかりません`);
	error(res.status, await messageOf(res));
}

// load から待たずに返す（ストリーミングする）Promise の中で使う。応答を流し始めた後なので画面全体の
// +error.svelte には行かず、この Promise の失敗として {#await} の {:catch} に届く。
// error() にしておくと「想定したエラー」としてメッセージがそのまま届く（普通の Error だと "Internal Error" に隠される）
export async function rejectWithApiError(res: ApiResponse): Promise<never> {
	error(res.status, await messageOf(res));
}
