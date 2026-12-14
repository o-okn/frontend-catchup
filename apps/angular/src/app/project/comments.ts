import { httpResource } from '@angular/common/http';
import { Component, inject, input, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { errorMessage } from '../api-error';
import type { CommentList } from '../api-types';
import { API_URL } from '../api-url';
import { Auth } from '../auth';
import { TasksApi } from '../tasks-api';
import { toSaveFailure } from '../task-values';

@Component({
  selector: 'app-comments',
  imports: [FormField, FormRoot],
  templateUrl: './comments.html',
})
export class Comments {
  private readonly apiUrl = inject(API_URL);
  private readonly api = inject(TasksApi);
  private readonly router = inject(Router);
  protected readonly user = inject(Auth).user;

  readonly taskId = input.required<number>();

  protected readonly comments = httpResource<CommentList>(
    () => `${this.apiUrl}/api/tasks/${this.taskId()}/comments`,
  );
  protected readonly errorMessage = errorMessage;

  // 送っている間のコメントの本文（一覧の下に薄く出す）
  protected readonly sending = signal<string | null>(null);
  protected readonly error = signal('');

  private readonly model = signal({ body: '' });
  protected readonly commentForm = form(
    this.model,
    (path) => {
      required(path.body);
    },
    {
      submission: {
        action: async (field) => {
          const body = field.body().value();
          this.error.set('');
          // 送り始めたら入力を空にし、送っている本文を一覧の下に出す
          this.sending.set(body);
          this.model.set({ body: '' });
          try {
            const comment = await this.api.postComment(this.taskId(), body);
            // API が返したコメントを手元の一覧に足す（読み直さない）
            this.comments.update((list) => list && { items: [...list.items, comment] });
          } catch (error) {
            const failure = toSaveFailure(error);
            if (failure.unauthorized) {
              await this.router.navigate(['/login'], {
                queryParams: { redirect: this.router.url },
              });
              return undefined;
            }
            this.error.set(
              failure.fieldErrors.body
                ? `コメントを確かめてください（${failure.fieldErrors.body}）`
                : failure.message,
            );
            // 失敗したら、送った文を入力欄に戻す（その間に打ち始めていなければ）
            if (this.model().body === '') this.model.set({ body });
          } finally {
            this.sending.set(null);
          }
          return undefined;
        },
        onInvalid: () => this.error.set('コメントを入力してください'),
      },
    },
  );
}
