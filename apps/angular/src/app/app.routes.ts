import { Routes } from '@angular/router';
import { AuthedLayout } from './authed-layout/authed-layout';
import { authGuard } from './auth.guard';
import { idParam } from './id-param';
import { Login } from './login/login';
import { NavigationError } from './navigation-error/navigation-error';

export const routes: Routes = [
  { path: 'login', component: Login, title: 'ログイン' },
  // 遷移の失敗の受け皿なので遅延読み込みにしない（チャンクが読めない失敗のとき、ここへの遷移まで失敗して繰り返さないように）
  { path: 'navigation-error', component: NavigationError, title: '読み込めませんでした' },
  // API を呼ばない実験のページ。ログインの枠（authGuard）の外なので、ログインは要らない。
  // title を付けない（ページの effect がタイトルを書き換えるので、ルーターには触らせない）
  {
    path: 'lab/reactivity',
    loadComponent: () => import('./lab/reactivity-lab').then((m) => m.ReactivityLab),
  },
  {
    path: 'lab/styling',
    loadComponent: () => import('./lab/styling-lab').then((m) => m.StylingLab),
    title: 'スタイリングの実験',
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
            path: 'tasks/new',
            loadComponent: () => import('./project/task-new').then((m) => m.TaskNew),
            title: 'タスクを作る',
          },
          {
            path: 'tasks/:taskId/edit',
            canMatch: [idParam('taskId')],
            loadComponent: () => import('./project/task-edit').then((m) => m.TaskEdit),
            title: 'タスクを編集する',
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
