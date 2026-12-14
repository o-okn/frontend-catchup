import { error, redirect } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { createClient } from 'api/client';
import { loginUrl, requestCookie, requireUser } from '#lib/server/session.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const client = createClient(API_URL, {
		headers: { cookie: requestCookie(event.request) }
	});
	const res = await client.api.projects.$get();
	if (res.status === 401) redirect(303, loginUrl(event.url));
	if (res.status !== 200) {
		const body = await res.json();
		error(res.status, body.error.message);
	}
	const { items } = await res.json();
	return { projects: items };
};
