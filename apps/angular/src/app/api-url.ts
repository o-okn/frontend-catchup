import { InjectionToken, inject, makeStateKey, TransferState } from '@angular/core';

export const defaultApiUrl = 'http://localhost:8787';

// サーバーで決めた API の URL をブラウザに渡す（HttpClient の転送キャッシュのキーを両方で揃えるため）
export const API_URL_STATE = makeStateKey<string>('apiUrl');

export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => inject(TransferState).get(API_URL_STATE, defaultApiUrl),
});
