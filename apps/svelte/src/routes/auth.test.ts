import { isRedirect, type Cookies } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { load as loadProjects } from './+page.server';
import { actions } from './login/+page.server';
import { POST as logout } from './logout/+server';

const aoi = { id: 'user-aoi', name: '佐藤 葵', email: 'aoi@example.com' };
const sessionCookie =
	'better-auth.session_token=abc.def; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax';
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
	fetchMock.mockReset();
	vi.unstubAllGlobals();
});

// cookies.parse（cookie パッケージの parseSetCookie）の代わり。テストで使う属性だけ読む
const fakeCookies = () => {
	const set = vi.fn();
	const parse = (header: string) => {
		const [pair, ...attributes] = header.split(';').map((part) => part.trim());
		const [name, value] = pair.split('=') as [string, string];
		return {
			name,
			value: decodeURIComponent(value),
			path: attributes.find((a) => a.startsWith('Path='))?.slice(5),
			httpOnly: attributes.includes('HttpOnly') || undefined
		};
	};
	return { cookies: { set, parse } as unknown as Cookies, set };
};

const caught = async (fn: () => unknown) => {
	try {
		await fn();
	} catch (error) {
		return error;
	}
	throw new Error('何も投げられなかった');
};

const loginRequest = (fields: Record<string, string>) =>
	new Request('http://localhost:3006/login?redirect=%2F%3Fpage%3D2', {
		method: 'POST',
		headers: { origin: 'http://localhost:3006' },
		body: new URLSearchParams(fields)
	});

describe('ログイン必須のページ', () => {
	it('ログインしていなければ、戻り先を付けてログイン画面へ飛ばす', async () => {
		const error = await caught(() =>
			loadProjects({
				locals: { user: null },
				url: new URL('http://localhost:3006/?page=2'),
				request: new Request('http://localhost:3006/?page=2')
			} as never)
		);

		expect(isRedirect(error) && error.location).toBe('/login?redirect=%2F%3Fpage%3D2');
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('ログインしていれば、ブラウザの Cookie を付けて API を呼ぶ', async () => {
		fetchMock.mockResolvedValue(Response.json({ items: [] }));

		const data = await loadProjects({
			locals: { user: aoi },
			url: new URL('http://localhost:3006/'),
			request: new Request('http://localhost:3006/', {
				headers: { cookie: 'better-auth.session_token=abc.def' }
			})
		} as never);

		expect(data).toEqual({ projects: [] });
		const [input, init] = fetchMock.mock.calls[0];
		const request = new Request(input, init);
		expect(request.headers.get('cookie')).toBe('better-auth.session_token=abc.def');
	});
});

describe('ログイン', () => {
	it('ログインできたら、Set-Cookie を書き写して戻り先へ飛ばす', async () => {
		fetchMock.mockResolvedValue(
			new Response('{}', { status: 200, headers: [['Set-Cookie', sessionCookie]] })
		);
		const { cookies, set } = fakeCookies();
		const request = loginRequest({ email: 'aoi@example.com', password: 'password1234' });

		const error = await caught(() =>
			actions.default({ request, cookies, url: new URL(request.url) } as never)
		);

		expect(isRedirect(error) && error.location).toBe('/?page=2');
		expect(set).toHaveBeenCalledWith('better-auth.session_token', 'abc.def', {
			path: '/',
			httpOnly: true,
			secure: false
		});
		const [url, init] = fetchMock.mock.calls[0];
		expect(new Request(url).url).toBe('http://localhost:8787/api/auth/sign-in/email');
		expect(init?.headers).toMatchObject({ Origin: 'http://localhost:3006' });
	});

	it('パスワードが違えば、401 とメッセージを返す', async () => {
		fetchMock.mockResolvedValue(Response.json({}, { status: 401 }));
		const { cookies, set } = fakeCookies();
		const request = loginRequest({ email: 'aoi@example.com', password: 'wrong' });

		const result = await actions.default({ request, cookies, url: new URL(request.url) } as never);

		expect(result).toMatchObject({
			status: 401,
			data: { email: 'aoi@example.com', message: 'メールアドレスかパスワードが違います' }
		});
		expect(set).not.toHaveBeenCalled();
	});
});

describe('ログアウト', () => {
	it('Cookie と Origin を付けてログアウトし、ログイン画面へ飛ばす', async () => {
		const cleared = 'better-auth.session_token=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax';
		fetchMock.mockResolvedValue(
			new Response('{}', { status: 200, headers: [['Set-Cookie', cleared]] })
		);
		const { cookies, set } = fakeCookies();
		const request = new Request('http://localhost:3006/logout', {
			method: 'POST',
			headers: { cookie: 'better-auth.session_token=abc.def', origin: 'http://localhost:3006' }
		});

		const error = await caught(() => logout({ request, cookies } as never));

		expect(isRedirect(error) && error.location).toBe('/login');
		expect(set).toHaveBeenCalledWith('better-auth.session_token', '', expect.anything());
		const [url, init] = fetchMock.mock.calls[0];
		expect(new Request(url).url).toBe('http://localhost:8787/api/auth/sign-out');
		expect(init?.headers).toMatchObject({
			cookie: 'better-auth.session_token=abc.def',
			Origin: 'http://localhost:3006'
		});
	});
});
