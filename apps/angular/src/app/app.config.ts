import { ApplicationConfig, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  provideRouter,
  RedirectCommand,
  Router,
  withComponentInputBinding,
  withNavigationErrorHandler,
  withRouterConfig,
} from '@angular/router';
import { routes } from './app.routes';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import { credentialsInterceptor } from './credentials.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      // URL のパラメータを、同じ名前のコンポーネントの input() に入れる
      withComponentInputBinding(),
      // 子のルート（タスクの一覧・詳細）にも親の :projectId を渡す
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      // ガードなどが投げたら、URL はそのままでエラーの画面に切り替える（何もしないと画面が空のまま）
      withNavigationErrorHandler(
        (error) =>
          new RedirectCommand(
            inject(Router).createUrlTree(['/navigation-error'], {
              queryParams: { from: error.url },
            }),
            { skipLocationChange: true },
          ),
      ),
    ),
    provideHttpClient(withInterceptors([credentialsInterceptor])),
    provideClientHydration(
      // Cookie 付きの応答も、サーバーからブラウザへ渡す（docs/05-login.md の Angular の節）
      withHttpTransferCacheOptions({
        includeRequestsWithAuthHeaders: true,
        includeRequestsWithCredentials: true,
      }),
    ),
  ],
};
