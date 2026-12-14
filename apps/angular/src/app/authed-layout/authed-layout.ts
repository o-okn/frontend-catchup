import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { Auth } from '../auth';

// ログイン後の全画面で共通の枠。子のルートは <router-outlet /> に入る
@Component({
  selector: 'app-authed-layout',
  imports: [RouterLink, RouterOutlet],
  templateUrl: './authed-layout.html',
})
export class AuthedLayout {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);

  protected readonly user = this.auth.user;

  protected async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
  }
}
