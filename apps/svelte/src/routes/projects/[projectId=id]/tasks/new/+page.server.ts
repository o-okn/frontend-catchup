import { redirect } from '@sveltejs/kit';
import { API_URL } from '$app/env/private';
import { requireUser } from '#lib/server/session.js';
import { actionFailure, mutationClient } from '#lib/server/tasks.js';
import { toTaskJson, toTaskValues } from '#lib/task-form.js';
import type { Actions, PageServerLoad } from './$types';

// 担当者の選択肢はレイアウトの load（project.members）を使うので、ここではログインを確かめるだけ
export const load: PageServerLoad = (event) => {
	requireUser(event);
};

export const actions = {
	// 作成に成功したら、作ったタスクの詳細へ 303。use:enhance は redirect を goto で辿り、
	// 移った先の load が動く（一覧も、次に開いたときにサーバーで読み直す）
	default: async ({ request, params, url }) => {
		const values = toTaskValues(await request.formData());
		const res = await mutationClient(API_URL, request).api.projects[':projectId'].tasks.$post({
			param: { projectId: String(params.projectId) },
			json: toTaskJson(values)
		});
		if (res.status !== 201) return await actionFailure(res, url, { values });
		const task = await res.json();
		redirect(303, `/projects/${params.projectId}/tasks/${task.id}`);
	}
} satisfies Actions;
