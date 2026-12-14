import { Component, inject, input, RESPONSE_INIT } from '@angular/core';
import { RouterLink } from '@angular/router';

// 「見つかりません」。サーバーで描いたときは、応答のステータスも 404 にする
@Component({
  selector: 'app-not-found-message',
  imports: [RouterLink],
  template: `
    <h2 class="mb-2 text-xl font-bold">見つかりません</h2>
    <p role="alert" class="text-red-600">{{ what() }}が見つかりません。</p>
    <a routerLink="/" class="mt-2 inline-block underline">プロジェクトの一覧へ</a>
  `,
})
export class NotFoundMessage {
  readonly what = input('ページ');

  constructor() {
    // サーバーで描いているときだけ値がある（ブラウザでは null）
    const responseInit = inject(RESPONSE_INIT);
    if (responseInit) responseInit.status = 404;
  }
}
