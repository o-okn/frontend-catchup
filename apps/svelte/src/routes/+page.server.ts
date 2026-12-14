import { error } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { createClient } from 'api/client';
import { devSessionCookie } from '#lib/server/dev-session.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const client = createClient(API_URL, {
		headers: { cookie: await devSessionCookie(API_URL, url.origin) }
	});
	const res = await client.api.projects.$get();
	if (res.status !== 200) {
		const body = await res.json();
		error(res.status, body.error.message);
	}
	const { items } = await res.json();
	return { projects: items };
};
