import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Auth } from './auth';

// ログイン必須のルートに付ける。ログインしていなければ、戻り先を付けてログイン画面へ
export const authGuard: CanActivateFn = async (_route, state) => {
  // inject は await より前に呼ぶ（await の後は注入のコンテキストの外になる）
  const auth = inject(Auth);
  const router = inject(Router);
  if (await auth.loadUser()) return true;
  return router.createUrlTree(['/login'], { queryParams: { redirect: state.url } });
};
