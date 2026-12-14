import { error } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { apiClient, rejectWithApiError, throwApiError } from '#lib/server/api.js';
import { requireUser } from '#lib/server/session.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const client = apiClient(API_URL, event.request);
	const param = { taskId: String(event.params.taskId) };

	// コメントは await せずに Promise のまま返す。SvelteKit は先に HTML を返し、届いたら流し込む
	const comments = client.api.tasks[':taskId'].comments.$get({ param }).then(async (res) => {
		if (res.status !== 200) return await rejectWithApiError(res);
		const { items } = await res.json();
		return items;
	});
	// 下で本文が失敗して return まで届かないと、この Promise の失敗を誰も受けない（Node の unhandled rejection）
	comments.catch(() => {});

	const res = await client.api.tasks[':taskId'].$get({ param });
	if (res.status !== 200) return await throwApiError(res, event.url, 'タスク');
	const task = await res.json();
	// 別のプロジェクトのタスク（/projects/2/tasks/1 など）も 404。API のタスクの詳細はプロジェクトを見ない
	if (task.projectId !== event.params.projectId) error(404, 'タスクが見つかりません');
	return { task, comments };
};
