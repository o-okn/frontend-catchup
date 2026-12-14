import { error, redirect } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { apiClient, throwApiError } from '#lib/server/api.js';
import { requireUser } from '#lib/server/session.js';
import { actionFailure, mutationClient } from '#lib/server/tasks.js';
import { toTaskJson, toTaskValues } from '#lib/task-form.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const res = await apiClient(API_URL, event.request).api.tasks[':taskId'].$get({
		param: { taskId: String(event.params.taskId) }
	});
	if (res.status !== 200) return await throwApiError(res, event.url, 'タスク');
	const task = await res.json();
	// 別のプロジェクトのタスクを、このプロジェクトの URL では出さない
	if (task.projectId !== event.params.projectId) error(404, 'タスクが見つかりません');
	return { task };
};

export const actions = {
	default: async ({ request, params, url }) => {
		const values = toTaskValues(await request.formData());
		const res = await mutationClient(API_URL, request).api.tasks[':taskId'].$patch({
			param: { taskId: String(params.taskId) },
			json: toTaskJson(values)
		});
		if (res.status !== 200) return await actionFailure(res, url, { values });
		redirect(303, `/projects/${params.projectId}/tasks/${params.taskId}`);
	}
} satisfies Actions;
