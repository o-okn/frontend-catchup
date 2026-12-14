import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    provideClientHydration(
      // 仮: サーバーで Cookie を付けた応答もブラウザに渡す（dev-session.interceptor.ts と一緒に #7 で見直す）
      withHttpTransferCacheOptions({ includeRequestsWithAuthHeaders: true }),
    ),
  ],
};
