import type { Handle } from '@sveltejs/kit/hooks';
import { API_URL } from '$app/env/private';
import { fetchUser } from '#lib/server/session.js';

// すべてのリクエスト（ページ・__data.json・フォームの action）の前に動く。
// ログイン中のユーザーを locals に入れるだけで、ページを守るのは各 load（requireUser）
export const handle: Handle = async ({ event, resolve }) => {
	event.locals.user = await fetchUser(API_URL, event.request);
	return resolve(event);
};
