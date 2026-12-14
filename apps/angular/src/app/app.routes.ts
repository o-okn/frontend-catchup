import { Routes } from '@angular/router';
import { authGuard } from './auth.guard';
import { Login } from './login/login';
import { Projects } from './projects/projects';

export const routes: Routes = [
  { path: '', component: Projects, title: 'プロジェクト', canActivate: [authGuard] },
  { path: 'login', component: Login, title: 'ログイン' },
];
