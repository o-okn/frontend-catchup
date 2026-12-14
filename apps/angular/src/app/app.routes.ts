import { Routes } from '@angular/router';
import { AuthedLayout } from './authed-layout/authed-layout';
import { authGuard } from './auth.guard';
import { idParam } from './id-param';
import { Login } from './login/login';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'ログイン' },
  {
    path: 'navigation-error',
    loadComponent: () =>
      import('./navigation-error/navigation-error').then((m) => m.NavigationError),
    title: '読み込めませんでした',
  },
  {
    // ログイン後の枠。path が空なので URL には出ない。ガードは枠に入るときに 1 回だけ動く
    path: '',
    component: AuthedLayout,
    canActivate: [authGuard],
    children: [
      {
        path: '',
        // 遅延読み込み: この画面のコードは、初めてこのルートに来たときに別のチャンクとして読む
        loadComponent: () => import('./projects/projects').then((m) => m.Projects),
        title: 'プロジェクト',
      },
      {
        path: 'projects/:projectId',
        canMatch: [idParam('projectId')],
        loadComponent: () => import('./project/project-layout').then((m) => m.ProjectLayout),
        children: [
          {
            path: '',
            loadComponent: () => import('./project/task-list').then((m) => m.TaskList),
            title: 'タスク',
          },
          {
            path: 'tasks/:taskId',
            canMatch: [idParam('taskId')],
            loadComponent: () => import('./project/task-detail').then((m) => m.TaskDetail),
            title: 'タスクの詳細',
          },
        ],
      },
    ],
  },
  {
    path: '**',
    loadComponent: () => import('./not-found/not-found').then((m) => m.NotFound),
    title: '見つかりません',
  },
];
