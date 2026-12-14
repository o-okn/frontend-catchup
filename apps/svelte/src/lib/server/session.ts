import { error, redirect, type Cookies, type RequestEvent } from '@sveltejs/kit';

export type User = { id: string; name: string; email: string };

// ブラウザから来たリクエストの Cookie ヘッダーだけを API に渡す
export const requestCookie = (request: Request): string => request.headers.get('cookie') ?? '';

// /api/auth/* への POST には Origin が要る。ブラウザが付けてきたものをそのまま渡し、
// 許可するかは API（WEB_ORIGINS）に決めさせる
export const requestOrigin = (request: Request): Record<string, string> => {
	const origin = request.headers.get('origin');
	return origin ? { Origin: origin } : {};
};

export async function fetchUser(apiUrl: string, request: Request): Promise<User | null> {
	const cookie = requestCookie(request);
	// Cookie がなければ API に聞くまでもない
	if (!cookie) return null;
	const res = await fetch(new URL('/api/auth/get-session', apiUrl), { headers: { cookie } });
	if (!res.ok) throw new Error(`ログインの状態を確かめられませんでした（${res.status}）`);
	const body = (await res.json()) as { user: User } | null;
	if (!body) return null;
	const { id, name, email } = body.user;
	return { id, name, email };
}

export const loginUrl = (url: URL): string =>
	`/login?redirect=${encodeURIComponent(url.pathname + url.search)}`;

// ログイン必須のページの load で呼ぶ。ログインしていなければ、戻り先を付けてログイン画面へ
export function requireUser({ locals, url }: Pick<RequestEvent, 'locals' | 'url'>): User {
	if (locals.sessionError) error(503, 'ログインの状態を確かめられませんでした');
	if (!locals.user) redirect(303, loginUrl(url));
	return locals.user;
}

// API の Set-Cookie を、ブラウザへの応答に書き写す。
// cookies.set は値を encodeURIComponent し直すので、parse で一度戻したものを渡す
export function copySetCookie(cookies: Cookies, res: Response): void {
	for (const header of res.headers.getSetCookie()) {
		const { name, value, ...options } = cookies.parse(header);
		cookies.set(name, value ?? '', {
			...options,
			path: options.path ?? '/',
			// SvelteKit の既定（本番では secure・httpOnly が true）ではなく、API が決めた属性に揃える
			httpOnly: options.httpOnly ?? false,
			secure: options.secure ?? false
		});
	}
}

export async function signIn(apiUrl: string, request: Request, email: string, password: string) {
	return await fetch(new URL('/api/auth/sign-in/email', apiUrl), {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', ...requestOrigin(request) },
		body: JSON.stringify({ email, password })
	});
}

export async function signOut(apiUrl: string, request: Request) {
	return await fetch(new URL('/api/auth/sign-out', apiUrl), {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json',
			cookie: requestCookie(request),
			...requestOrigin(request)
		},
		body: '{}'
	});
}
