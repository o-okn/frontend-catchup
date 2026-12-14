import { isHttpError, isRedirect } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { params } from '../../../params';
import { load as loadProject } from './+layout.server';
import { load as loadTasks } from './+page.server';
import { load as loadTask } from './tasks/[taskId=id]/+page.server';

const aoi = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' };
const task = { id: 3, projectId: 1, title: 'トップページのデザイン案' };
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
	fetchMock.mockReset();
	vi.unstubAllGlobals();
});

// load に渡す event のうち、使うものだけ。params は matcher（id）が数に変えた後の値
const event = (path: string, routeParams: Record<string, number>, user: typeof aoi | null = aoi) =>
	({
		locals: { user },
		params: routeParams,
		url: new URL(`http://localhost:3006${path}`),
		request: new Request(`http://localhost:3006${path}`, {
			headers: { cookie: 'better-auth.session_token=abc.def' }
		})
	}) as never;

const caught = async (fn: () => unknown) => {
	try {
		await fn();
	} catch (error) {
		return error;
	}
	throw new Error('何も投げられなかった');
};

const apiError = (status: number, message: string) =>
	Response.json({ error: { code: 'x', message } }, { status });

describe('params の id（[projectId=id]）', () => {
	it.each([
		['1', 1],
		['42', 42],
		['0', undefined],
		['01', undefined],
		['abc', undefined],
		['1.5', undefined]
	])('%j → %j', (value, expected) => {
		const result: unknown = params.id['~standard'].validate(value);
		if (expected === undefined) expect(result).toHaveProperty('issues');
		else expect(result).toEqual({ value: expected });
	});
});

describe('プロジェクトのレイアウトの load', () => {
	it('ブラウザの Cookie を付けてプロジェクトを取る', async () => {
		fetchMock.mockResolvedValue(Response.json({ id: 1, name: 'Web サイトのリニューアル' }));

		const data = await loadProject(event('/projects/1', { projectId: 1 }));

		expect(data).toMatchObject({ project: { id: 1 } });
		const request = new Request(fetchMock.mock.calls[0][0], fetchMock.mock.calls[0][1]);
		expect(request.url).toBe('http://localhost:8787/api/projects/1');
		expect(request.headers.get('cookie')).toBe('better-auth.session_token=abc.def');
	});

	it.each([404, 403])('API の %i は 404（メンバーでないことも知らせない）', async (status) => {
		fetchMock.mockResolvedValue(apiError(status, 'x'));

		const error = await caught(() => loadProject(event('/projects/2', { projectId: 2 })));

		expect(isHttpError(error, 404) && error.body.message).toBe('プロジェクトが見つかりません');
	});

	it('API の 503 はそのまま。メッセージも渡す', async () => {
		fetchMock.mockResolvedValue(apiError(503, '意図的な失敗です'));

		const error = await caught(() => loadProject(event('/projects/1', { projectId: 1 })));

		expect(isHttpError(error, 503) && error.body.message).toBe('意図的な失敗です');
	});

	it('hooks で get-session が失敗していたら 503（ログイン画面へは飛ばさない）', async () => {
		const failed = {
			...(event('/projects/1', { projectId: 1 }, null) as object),
			locals: { user: null, sessionError: true }
		};

		const error = await caught(() => loadProject(failed as never));

		expect(isHttpError(error, 503)).toBe(true);
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('API の 401（途中でセッションが切れた）はログイン画面へ', async () => {
		fetchMock.mockResolvedValue(apiError(401, 'x'));

		const error = await caught(() => loadTasks(event('/projects/1', { projectId: 1 })));

		expect(isRedirect(error) && error.location).toBe('/login?redirect=%2Fprojects%2F1');
	});
});

describe('タスクの一覧の load', () => {
	it('URL の検索パラメータを確かめて API のクエリにする（1 ページ 10 件）', async () => {
		fetchMock.mockResolvedValue(
			Response.json({ items: [], page: 2, perPage: 10, total: 0, totalPages: 0 })
		);

		const data = await loadTasks(
			event('/projects/1?status=doing&q=%E3%81%8A&sort=id&page=2', { projectId: 1 })
		);

		const url = new URL(new Request(fetchMock.mock.calls[0][0], fetchMock.mock.calls[0][1]).url);
		expect(url.pathname).toBe('/api/projects/1/tasks');
		expect(Object.fromEntries(url.searchParams)).toEqual({
			status: 'doing',
			q: 'お',
			page: '2',
			perPage: '10'
		});
		expect(data).toMatchObject({ query: { status: 'doing', q: 'お', page: 2 } });
	});
});

describe('タスクの詳細の load', () => {
	it('本文は待ち、コメントは Promise のまま返す', async () => {
		fetchMock.mockImplementation((input) =>
			new Request(input).url.endsWith('/comments')
				? Promise.resolve(Response.json({ items: [{ id: 1, body: 'いいですね' }] }))
				: Promise.resolve(Response.json(task))
		);

		const data = (await loadTask(event('/projects/1/tasks/3', { projectId: 1, taskId: 3 }))) as {
			task: typeof task;
			comments: Promise<unknown>;
		};

		expect(data.task).toEqual(task);
		expect(data.comments).toBeInstanceOf(Promise);
		expect(await data.comments).toEqual([{ id: 1, body: 'いいですね' }]);
	});

	it('別のプロジェクトのタスクは 404', async () => {
		fetchMock.mockImplementation((input) =>
			new Request(input).url.endsWith('/comments')
				? Promise.resolve(Response.json({ items: [] }))
				: Promise.resolve(Response.json(task))
		);

		const error = await caught(() =>
			loadTask(event('/projects/2/tasks/3', { projectId: 2, taskId: 3 }))
		);

		expect(isHttpError(error, 404)).toBe(true);
	});

	it('コメントの失敗は Promise の失敗（ページは出す）', async () => {
		fetchMock.mockImplementation((input) =>
			new Request(input).url.endsWith('/comments')
				? Promise.resolve(apiError(503, '意図的な失敗です'))
				: Promise.resolve(Response.json(task))
		);

		const data = (await loadTask(event('/projects/1/tasks/3', { projectId: 1, taskId: 3 }))) as {
			comments: Promise<unknown>;
		};

		await expect(data.comments).rejects.toMatchObject({
			status: 503,
			body: { message: '意図的な失敗です' }
		});
	});
});
