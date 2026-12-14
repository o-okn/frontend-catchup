import { fail, redirect } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { safeRedirect } from '#lib/safe-redirect.js';
import { copySetCookie, signIn } from '#lib/server/session.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	// ログイン済みなら、ログイン画面は要らない
	if (locals.user) redirect(303, safeRedirect(url.searchParams.get('redirect')));
};

export const actions = {
	default: async ({ request, cookies, url }) => {
		const form = await request.formData();
		const email = form.get('email');
		const password = form.get('password');
		if (typeof email !== 'string' || typeof password !== 'string') {
			return fail(400, { email: '', message: 'メールアドレスとパスワードを入れてください' });
		}
		const res = await signIn(API_URL, request, email, password);
		if (res.status === 401) {
			return fail(401, { email, message: 'メールアドレスかパスワードが違います' });
		}
		if (!res.ok) {
			return fail(res.status, { email, message: `ログインできませんでした（${res.status}）` });
		}
		copySetCookie(cookies, res);
		// フォームは今の URL（/login?redirect=...）に送られるので、戻り先は URL から読む
		redirect(303, safeRedirect(url.searchParams.get('redirect')));
	}
} satisfies Actions;
