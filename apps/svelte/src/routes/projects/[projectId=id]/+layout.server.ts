import { API_URL } from '$app/env/private';
import { apiClient, throwApiError } from '#lib/server/api.js';
import { requireUser } from '#lib/server/session.js';
import type { LayoutServerLoad } from './$types';

// プロジェクトの画面の共通部分（ヘッダー）のデータ。使うのは params.projectId だけなので、
// タスクの一覧 ↔ 詳細の遷移ではこの load は動き直さない
export const load: LayoutServerLoad = async (event) => {
	requireUser(event);
	// [projectId=id] の matcher が数に変えているので、params.projectId は number
	const projectId = event.params.projectId;
	const res = await apiClient(API_URL, event.request).api.projects[':projectId'].$get({
		param: { projectId: String(projectId) }
	});
	if (res.status !== 200) return await throwApiError(res, event.url, 'プロジェクト');
	return { project: await res.json() };
};
