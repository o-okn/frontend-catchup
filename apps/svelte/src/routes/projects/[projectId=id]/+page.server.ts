import { API_URL } from '$app/env/private';
import { apiClient, throwApiError } from '#lib/server/api.js';
import { requireUser } from '#lib/server/session.js';
import type { PageServerLoad } from './$types';

// /projects/:projectId のタスクの一覧。レイアウトの load と並んで動く（parent() を待たない）
export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const res = await apiClient(API_URL, event.request).api.projects[':projectId'].tasks.$get({
		param: { projectId: String(event.params.projectId) },
		query: {}
	});
	if (res.status !== 200) return await throwApiError(res, event.url, 'プロジェクト');
	return { tasks: await res.json() };
};
