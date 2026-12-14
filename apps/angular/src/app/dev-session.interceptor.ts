import { HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject, REQUEST } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { API_URL } from './api-url';

// 仮: 認証を作るまで（#7）、サーバーでシードの 1 人目としてログインした Cookie を付ける。#7 で消す
const devUser = { email: 'aoi@example.com', password: 'password1234' };

const devSessionCookie = async (apiUrl: string, origin: string): Promise<string> => {
  const res = await fetch(new URL('/api/auth/sign-in/email', apiUrl), {
    method: 'POST',
    // Node.js の fetch は Sec-Fetch-Mode を付けるので、Better Auth は Origin を求める
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(devUser),
  });
  if (!res.ok) throw new Error(`シードのユーザーでログインできません: ${res.status}`);
  return res.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
};

export const devSessionInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  const apiUrl = inject(API_URL);
  const request = inject(REQUEST);
  if (!request || !req.url.startsWith(apiUrl)) return next(req);
  return from(devSessionCookie(apiUrl, new URL(request.url).origin)).pipe(
    switchMap((cookie) => next(req.clone({ setHeaders: { cookie } }))),
  );
};
