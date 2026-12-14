import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideClientHydration, withHttpTransferCacheOptions } from '@angular/platform-browser';
import { credentialsInterceptor } from './credentials.interceptor';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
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
