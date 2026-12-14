import { error, redirect } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { copySetCookie, signOut } from '#lib/server/session.js';
import type { RequestHandler } from './$types';

// ヘッダーのフォームの POST を受ける。画面はないので +server.ts にした
export const POST: RequestHandler = async ({ request, cookies }) => {
	const res = await signOut(API_URL, request);
	if (!res.ok) error(res.status, `ログアウトできませんでした（${res.status}）`);
	copySetCookie(cookies, res);
	redirect(303, '/login');
};
