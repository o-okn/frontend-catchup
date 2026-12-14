import type { Handle } from '@sveltejs/kit/hooks';
import { API_URL } from '$app/env/private';
import { fetchUser } from '#lib/server/session.js';

// すべてのリクエスト（ページ・__data.json・フォームの action）の前に動く。
// ログイン中のユーザーを locals に入れるだけで、ページを守るのは各 load（requireUser）
export const handle: Handle = async ({ event, resolve }) => {
	try {
		event.locals.user = await fetchUser(API_URL, event.request);
		event.locals.sessionError = false;
	} catch {
		// ここで投げると +error.svelte ではなく素の error.html になるので、印だけ付けて requireUser に 503 を投げさせる
		event.locals.user = null;
		event.locals.sessionError = true;
	}
	return resolve(event);
};
