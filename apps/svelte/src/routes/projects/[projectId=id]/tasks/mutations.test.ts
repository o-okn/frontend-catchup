import { isActionFailure, isHttpError, isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actions as newActions } from './new/+page.server';
import { actions as editActions } from './[taskId=id]/edit/+page.server';
import { actions as detailActions } from './[taskId=id]/+page.server';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
	fetchMock.mockReset();
	vi.unstubAllGlobals();
});

// action に渡す event のうち、使うものだけ。ブラウザの普通の POST（FormData）と同じ形
const event = (path: string, params: Record<string, number>, fields: Record<string, string>) => {
	const body = new FormData();
	for (const [name, value] of Object.entries(fields)) body.set(name, value);
	return {
		params,
		url: new URL(`http://localhost:3006${path}`),
		request: new Request(`http://localhost:3006${path}`, {
			method: 'POST',
			body,
			headers: { cookie: 'better-auth.session_token=abc.def', origin: 'http://localhost:3006' }
		})
	} as never;
};

const caught = async (fn: () => unknown) => {
	try {
		await fn();
	} catch (error) {
		return error;
	}
	throw new Error('何も投げられなかった');
};

const sent = (n = 0) => new Request(fetchMock.mock.calls[n][0], fetchMock.mock.calls[n][1]);

const invalid = (issues: { path: string; message: string }[]) =>
	Response.json({ error: { code: 'validation_failed', message: 'x', issues } }, { status: 422 });

const fields = {
	title: '新しいタスク',
	body: '',
	status: 'todo',
	priority: 'high',
	dueAt: '',
	assigneeId: 'user-ren'
};

describe('作成（tasks/new の action）', () => {
	it('Cookie と Origin を付けて POST し、作ったタスクの詳細へ 303', async () => {
		fetchMock.mockResolvedValue(Response.json({ id: 31, projectId: 1 }, { status: 201 }));

		const error = await caught(() =>
			newActions.default(event('/projects/1/tasks/new', { projectId: 1 }, fields))
		);

		expect(isRedirect(error) && [error.status, error.location]).toEqual([
			303,
			'/projects/1/tasks/31'
		]);
		const request = sent();
		expect([request.method, request.url]).toEqual([
			'POST',
			'http://localhost:8787/api/projects/1/tasks'
		]);
		expect(request.headers.get('cookie')).toBe('better-auth.session_token=abc.def');
		expect(request.headers.get('origin')).toBe('http://localhost:3006');
		expect(await request.json()).toEqual({
			title: '新しいタスク',
			body: '',
			status: 'todo',
			priority: 'high',
			dueAt: null,
			assigneeId: 'user-ren'
		});
	});

	it('422 は fail(422)。入力欄ごとのエラーと、送った値を返す', async () => {
		fetchMock.mockResolvedValue(invalid([{ path: 'title', message: 'Too small' }]));

		const result = await newActions.default(
			event('/projects/1/tasks/new', { projectId: 1 }, { ...fields, title: '   ' })
		);

		expect(isActionFailure(result)).toBe(true);
		expect(result).toMatchObject({
			status: 422,
			data: {
				message: '入力を確かめてください',
				fieldErrors: { title: 'Too small' },
				values: { title: '   ', priority: 'high', assigneeId: 'user-ren' }
			}
		});
	});

	it('API の 401 はログイン画面へ。戻り先に action の名前を残さない', async () => {
		fetchMock.mockResolvedValue(
			Response.json({ error: { code: 'x', message: 'x' } }, { status: 401 })
		);

		const error = await caught(() =>
			detailActions.status(
				event('/projects/1/tasks/3?/status', { projectId: 1, taskId: 3 }, { status: 'done' })
			)
		);

		expect(isRedirect(error) && error.location).toBe('/login?redirect=%2Fprojects%2F1%2Ftasks%2F3');
	});
});

describe('編集（tasks/:taskId/edit の action）', () => {
	it('PATCH して詳細へ 303', async () => {
		fetchMock.mockResolvedValue(Response.json({ id: 3, projectId: 1 }));

		const error = await caught(() =>
			editActions.default(event('/projects/1/tasks/3/edit', { projectId: 1, taskId: 3 }, fields))
		);

		expect(isRedirect(error) && error.location).toBe('/projects/1/tasks/3');
		expect([sent().method, sent().url]).toEqual(['PATCH', 'http://localhost:8787/api/tasks/3']);
	});

	it.each([404, 403])('API の %i は「見つかりません」', async (status) => {
		fetchMock.mockResolvedValue(Response.json({ error: { code: 'x', message: 'x' } }, { status }));

		const result = await editActions.default(
			event('/projects/1/tasks/3/edit', { projectId: 1, taskId: 3 }, fields)
		);

		expect(result).toMatchObject({
			status,
			data: { message: '見つかりません（削除されたか、メンバーではありません）' }
		});
	});
});

describe('タスクの詳細の名前付き action', () => {
	it('?/status は status だけを PATCH し、intent を返す', async () => {
		fetchMock.mockResolvedValue(Response.json({ id: 3, projectId: 1, status: 'done' }));

		const result = await detailActions.status(
			event('/projects/1/tasks/3?/status', { projectId: 1, taskId: 3 }, { status: 'done' })
		);

		expect(result).toEqual({ intent: 'status' });
		expect(await sent().json()).toEqual({ status: 'done' });
	});

	it('?/status の知らない値は 400。API を呼ばない', async () => {
		const error = await caught(() =>
			detailActions.status(
				event('/projects/1/tasks/3?/status', { projectId: 1, taskId: 3 }, { status: 'later' })
			)
		);

		expect(isHttpError(error, 400)).toBe(true);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('?/status の 503 は fail(503)', async () => {
		fetchMock.mockResolvedValue(
			Response.json({ error: { code: 'x', message: 'x' } }, { status: 503 })
		);

		const result = await detailActions.status(
			event('/projects/1/tasks/3?/status', { projectId: 1, taskId: 3 }, { status: 'done' })
		);

		expect(result).toMatchObject({
			status: 503,
			data: { intent: 'status', message: '保存できませんでした（503）' }
		});
	});

	it('?/comment は本文を POST する。422 は intent と送った本文を返す', async () => {
		fetchMock.mockResolvedValueOnce(Response.json({ id: 9 }, { status: 201 }));
		const ok = await detailActions.comment(
			event('/projects/1/tasks/3?/comment', { projectId: 1, taskId: 3 }, { body: 'いいですね' })
		);
		expect(ok).toEqual({ intent: 'comment' });
		expect(sent().url).toBe('http://localhost:8787/api/tasks/3/comments');
		expect(await sent().json()).toEqual({ body: 'いいですね' });

		fetchMock.mockResolvedValueOnce(invalid([{ path: 'body', message: 'Too small' }]));
		const failed = await detailActions.comment(
			event('/projects/1/tasks/3?/comment', { projectId: 1, taskId: 3 }, { body: '  ' })
		);
		expect(failed).toMatchObject({
			status: 422,
			data: { intent: 'comment', fieldErrors: { body: 'Too small' }, values: { body: '  ' } }
		});
	});
});
