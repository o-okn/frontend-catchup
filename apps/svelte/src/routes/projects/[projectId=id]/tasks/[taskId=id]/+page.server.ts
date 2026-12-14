import { error } from '@sveltejs/kit';
import { taskStatuses } from 'api/client';
import { API_URL } from '$app/env/private';
import { apiClient, rejectWithApiError, throwApiError } from '#lib/server/api.js';
import { requireUser } from '#lib/server/session.js';
import { actionFailure, mutationClient } from '#lib/server/tasks.js';
import { formText } from '#lib/task-form.js';
import type { Actions, PageServerLoad } from './$types';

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

// このページの 2 つのフォームの送り先（名前付きの action。<form action="?/status"> のように選ぶ）。
// 成功を返すと、use:enhance はこのページの load を動かし直す（JS なしならページ全体をサーバーで描き直す）
export const actions = {
	status: async ({ request, params, url }) => {
		const form = await request.formData();
		const status = taskStatuses.find((value) => value === form.get('status'));
		if (!status) error(400, 'ステータスが不正です');
		const res = await mutationClient(API_URL, request).api.tasks[':taskId'].$patch({
			param: { taskId: String(params.taskId) },
			json: { status }
		});
		if (res.status !== 200) return await actionFailure(res, url, { intent: 'status' });
		return { intent: 'status' as const };
	},
	comment: async ({ request, params, url }) => {
		const body = formText(await request.formData(), 'body');
		const res = await mutationClient(API_URL, request).api.tasks[':taskId'].comments.$post({
			param: { taskId: String(params.taskId) },
			json: { body }
		});
		if (res.status !== 201) {
			return await actionFailure(res, url, { intent: 'comment', values: { body } });
		}
		return { intent: 'comment' as const };
	}
} satisfies Actions;
