import { HttpHandlerFn, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject, REQUEST } from '@angular/core';
import { API_URL } from './api-url';

// API へのリクエストに Cookie を付ける。サーバーとブラウザの両方で動く
export const credentialsInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  if (!req.url.startsWith(inject(API_URL))) return next(req);
  // サーバーで描画しているときだけ、受け取ったリクエストがある（ブラウザでは null）
  const request = inject(REQUEST);
  const cookie = request?.headers.get('cookie');
  return next(
    req.clone({
      // ブラウザ: 別 Origin（8787）なので credentials: 'include' にする
      withCredentials: true,
      // サーバー: ブラウザから来た Cookie ヘッダーだけを転送する
      ...(cookie ? { setHeaders: { cookie } } : {}),
    }),
  );
};
