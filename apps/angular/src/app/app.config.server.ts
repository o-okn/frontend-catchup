import { mergeApplicationConfig, ApplicationConfig, inject, TransferState } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { appConfig } from './app.config';
import { serverRoutes } from './app.routes.server';
import { API_URL, API_URL_STATE, defaultApiUrl } from './api-url';
import { devSessionInterceptor } from './dev-session.interceptor';

const serverConfig: ApplicationConfig = {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    provideHttpClient(withInterceptors([devSessionInterceptor])),
    {
      provide: API_URL,
      useFactory: () => {
        const apiUrl = process.env['API_URL'] || defaultApiUrl;
        inject(TransferState).set(API_URL_STATE, apiUrl);
        return apiUrl;
      },
    },
  ],
};

export const config = mergeApplicationConfig(appConfig, serverConfig);
