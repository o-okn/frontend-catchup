import { Component, inject, RESPONSE_INIT } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { safeRedirect } from '../safe-redirect';

// 遷移そのものの失敗（ガードの get-session が落ちたなど）の画面。app.config.ts の withNavigationErrorHandler が、
// アドレスバーを変えずに（skipLocationChange）ここへ切り替える。from は失敗した遷移の行き先
@Component({
  selector: 'app-navigation-error',
  template: `
    <main class="mx-auto max-w-2xl p-6">
      <p role="alert" class="text-red-600">
        読み込めませんでした。時間をおいてもう一度試してください。
        <button type="button" class="ml-2 underline" (click)="retry()">もう一度</button>
      </p>
    </main>
  `,
})
export class NavigationError {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    const responseInit = inject(RESPONSE_INIT);
    if (responseInit) responseInit.status = 503;
  }

  protected retry(): void {
    void this.router.navigateByUrl(safeRedirect(this.route.snapshot.queryParamMap.get('from')));
  }
}
