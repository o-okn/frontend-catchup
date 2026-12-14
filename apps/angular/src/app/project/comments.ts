import { httpResource } from '@angular/common/http';
import { Component, inject, input } from '@angular/core';
import { errorMessage } from '../api-error';
import type { CommentList } from '../api-types';
import { API_URL } from '../api-url';

@Component({
  selector: 'app-comments',
  templateUrl: './comments.html',
})
export class Comments {
  private readonly apiUrl = inject(API_URL);

  readonly taskId = input.required<number>();

  protected readonly comments = httpResource<CommentList>(
    () => `${this.apiUrl}/api/tasks/${this.taskId()}/comments`,
  );
  protected readonly errorMessage = errorMessage;
}
