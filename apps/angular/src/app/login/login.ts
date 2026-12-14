import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { ActivatedRoute, Router } from '@angular/router';
import { Auth } from '../auth';
import { safeRedirect } from '../safe-redirect';

@Component({
  selector: 'app-login',
  imports: [FormField, FormRoot],
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected readonly errorMessage = signal('');

  protected readonly loginForm = form(
    signal({ email: '', password: '' }),
    (path) => {
      required(path.email);
      required(path.password);
    },
    {
      submission: {
        action: async (field) => {
          this.errorMessage.set('');
          const { email, password } = field().value();
          try {
            await this.auth.login(email, password);
          } catch (error) {
            this.errorMessage.set(
              error instanceof HttpErrorResponse && error.status === 401
                ? 'メールアドレスかパスワードが違います'
                : 'ログインできませんでした',
            );
            return;
          }
          await this.router.navigateByUrl(
            safeRedirect(this.route.snapshot.queryParamMap.get('redirect')),
          );
        },
      },
    },
  );
}
