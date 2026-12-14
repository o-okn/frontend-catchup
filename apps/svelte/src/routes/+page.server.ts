import { API_URL } from '$app/env/private';
import { apiClient, throwApiError } from '#lib/server/api.js';
import { requireUser } from '#lib/server/session.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const res = await apiClient(API_URL, event.request).api.projects.$get();
	if (res.status !== 200) return await throwApiError(res, event.url, 'プロジェクト');
	const { items } = await res.json();
	return { projects: items };
};
